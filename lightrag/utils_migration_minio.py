"""
Migration utility for uploading existing documents to MinIO and ensuring full_doc_id is present.

This script helps migrate existing LightRAG data to:
1. Upload documents to MinIO for secure sharing
2. Ensure full_doc_id is present in all chunks for hyperlink generation
"""

import asyncio
import logging
import os
from pathlib import Path
from typing import Optional, Dict, Any, List
from lightrag.utils import logger
from lightrag.base import DocProcessingStatus, DocStatus

logger = logging.getLogger(__name__)


async def migrate_documents_to_minio(
    rag_instance,
    input_dir: Path,
    minio_endpoint: str,
    minio_access_key: str,
    minio_secret_key: str,
    minio_bucket: str,
    minio_secure: bool = False,
) -> Dict[str, Any]:
    """
    Migrate existing documents to MinIO storage.
    
    Args:
        rag_instance: LightRAG instance with initialized storages
        input_dir: Directory containing original document files (or __enqueued__ subdirectory)
        minio_endpoint: MinIO endpoint (e.g., "minio:9000" or "localhost:9000")
        minio_access_key: MinIO access key
        minio_secret_key: MinIO secret key
        minio_bucket: MinIO bucket name
        minio_secure: Whether to use HTTPS (default: False)
        
    Returns:
        Dict with migration statistics
    """
    stats = {
        "total_documents": 0,
        "documents_uploaded": 0,
        "documents_skipped": 0,
        "documents_failed": 0,
        "files_deleted": 0,
        "errors": [],
    }
    
    try:
        from minio import Minio
        from minio.error import S3Error
        
        # Initialize MinIO client
        minio_client = Minio(
            minio_endpoint,
            access_key=minio_access_key,
            secret_key=minio_secret_key,
            secure=minio_secure,
        )
        
        # Ensure bucket exists
        try:
            if not minio_client.bucket_exists(minio_bucket):
                minio_client.make_bucket(minio_bucket)
                logger.info(f"Created MinIO bucket: {minio_bucket}")
        except S3Error as e:
            logger.error(f"Error creating/checking MinIO bucket: {e}")
            stats["errors"].append(f"Bucket error: {str(e)}")
            return stats
        
        # Get all documents from doc_status
        # Handle different storage types
        if hasattr(rag_instance.doc_status, "_data"):
            # JsonDocStatusStorage - access _data directly with lock
            async with rag_instance.doc_status._storage_lock:
                all_docs_status = dict(rag_instance.doc_status._data)
        elif hasattr(rag_instance.doc_status, "get_all"):
            # Storage types that have get_all method
            all_docs_status = await rag_instance.doc_status.get_all()
        else:
            # Fallback: use pagination to get all documents
            all_docs_status = {}
            page = 1
            page_size = 200
            while True:
                docs, total = await rag_instance.doc_status.get_docs_paginated(
                    status_filter=None, page=page, page_size=page_size
                )
                for doc_id, doc_status in docs:
                    # Convert DocProcessingStatus to dict
                    if hasattr(doc_status, "__dict__"):
                        all_docs_status[doc_id] = doc_status.__dict__
                    else:
                        all_docs_status[doc_id] = doc_status
                if len(docs) < page_size:
                    break
                page += 1
        
        stats["total_documents"] = len(all_docs_status)
        
        logger.info(f"Starting MinIO migration for {stats['total_documents']} documents")
        
        # Check both input_dir and __enqueued__ subdirectory
        enqueued_dir = input_dir / "__enqueued__"
        
        for doc_id, doc_status_data in all_docs_status.items():
            file_path_str = doc_status_data.get("file_path", "")
            if not file_path_str or file_path_str == "unknown_source":
                stats["documents_skipped"] += 1
                logger.warning(f"Skipping doc {doc_id}: No file_path")
                continue
            
            # Try to find the file in multiple locations
            file_path = None
            possible_paths = [
                input_dir / file_path_str,
                enqueued_dir / file_path_str,
                # Also try with just the filename in case path includes subdirectories
                input_dir / Path(file_path_str).name,
                enqueued_dir / Path(file_path_str).name,
            ]
            
            for possible_path in possible_paths:
                if possible_path.exists() and possible_path.is_file():
                    file_path = possible_path
                    break
            
            if not file_path:
                stats["documents_skipped"] += 1
                logger.warning(f"Skipping doc {doc_id}: File not found. Searched in: {', '.join(str(p) for p in possible_paths)}")
                # Don't fail the migration if file is missing - just skip it
                continue
            
            # Check if already in MinIO
            object_name = f"{doc_id}/{Path(file_path_str).name}"
            try:
                # Try to stat the object to see if it exists
                minio_client.stat_object(minio_bucket, object_name)
                stats["documents_skipped"] += 1
                logger.info(f"Skipping doc {doc_id}: Already exists in MinIO as {object_name}")
                continue
            except S3Error as e:
                if e.code == "NoSuchKey":
                    # Object doesn't exist, proceed with upload
                    pass
                else:
                    stats["documents_failed"] += 1
                    stats["errors"].append(f"Error checking MinIO for {doc_id}: {str(e)}")
                    logger.error(f"Error checking MinIO for doc {doc_id}: {e}")
                    continue
            
            # Verify file exists and is readable before attempting upload
            try:
                if not file_path.exists():
                    stats["documents_skipped"] += 1
                    logger.warning(f"Skipping doc {doc_id}: File no longer exists at {file_path}")
                    continue
                
                if not file_path.is_file():
                    stats["documents_skipped"] += 1
                    logger.warning(f"Skipping doc {doc_id}: Path is not a file: {file_path}")
                    continue
                
                # Check file is readable
                if not os.access(file_path, os.R_OK):
                    stats["documents_skipped"] += 1
                    logger.warning(f"Skipping doc {doc_id}: File is not readable: {file_path}")
                    continue
            except Exception as e:
                stats["documents_skipped"] += 1
                logger.warning(f"Skipping doc {doc_id}: Error checking file: {e}")
                continue
            
            # Upload file to MinIO with retry logic
            max_retries = 3
            retry_delay = 2  # seconds
            uploaded = False
            
            for attempt in range(max_retries):
                try:
                    with open(file_path, "rb") as file_data:
                        file_stat = file_path.stat()
                        minio_client.put_object(
                            minio_bucket,
                            object_name,
                            file_data,
                            file_stat.st_size,
                            content_type="application/octet-stream",
                        )
                    stats["documents_uploaded"] += 1
                    logger.info(f"Uploaded doc {doc_id} to MinIO: {object_name}")
                    uploaded = True
                    
                    # Delete local file after successful upload
                    try:
                        if file_path.exists() and file_path.is_file():
                            file_path.unlink()
                            stats["files_deleted"] += 1
                            logger.info(f"Deleted local file after MinIO upload: {file_path}")
                        else:
                            logger.warning(f"File {file_path} no longer exists, skipping deletion")
                    except Exception as delete_error:
                        logger.error(f"Failed to delete local file {file_path} after MinIO upload: {delete_error}")
                        # Don't fail the migration if deletion fails - file is already in MinIO
                    
                    break
                except FileNotFoundError:
                    stats["documents_skipped"] += 1
                    logger.warning(f"Skipping doc {doc_id}: File was deleted during migration: {file_path}")
                    uploaded = True  # Mark as handled (skipped, not failed)
                    break
                except Exception as e:
                    if attempt < max_retries - 1:
                        logger.warning(f"Upload attempt {attempt + 1} failed for {doc_id}, retrying in {retry_delay}s: {e}")
                        import time
                        time.sleep(retry_delay)
                        retry_delay *= 2  # Exponential backoff
                    else:
                        stats["documents_failed"] += 1
                        stats["errors"].append(f"Error uploading {doc_id} after {max_retries} attempts: {str(e)}")
                        logger.error(f"Error uploading doc {doc_id} to MinIO after {max_retries} attempts: {e}")
            
            if not uploaded:
                continue
        
        logger.info(f"MinIO migration completed: {stats}")
        return stats
        
    except ImportError:
        logger.error("MinIO client not available. Install with: pip install minio")
        stats["errors"].append("MinIO client not available")
        return stats
    except Exception as e:
        logger.error(f"MinIO migration failed: {e}")
        stats["errors"].append(f"Migration failed: {str(e)}")
        return stats


async def ensure_full_doc_id_in_chunks(
    rag_instance,
) -> Dict[str, Any]:
    """
    Ensure full_doc_id is present in all chunks.
    
    This function backfills full_doc_id for chunks that might be missing it
    by looking up the document from file_path.
    
    Args:
        rag_instance: LightRAG instance with initialized storages
        
    Returns:
        Dict with migration statistics
    """
    stats = {
        "total_chunks": 0,
        "chunks_with_full_doc_id": 0,
        "chunks_updated": 0,
        "chunks_skipped": 0,
        "errors": [],
    }
    
    try:
        # Get all chunks from text_chunks storage
        # Handle different storage types
        if hasattr(rag_instance.text_chunks, "_data"):
            # JsonKVStorage - access _data directly with lock
            async with rag_instance.text_chunks._storage_lock:
                all_chunk_keys = list(rag_instance.text_chunks._data.keys())
        elif hasattr(rag_instance.text_chunks, "get_all_keys"):
            # Storage types that have get_all_keys method
            all_chunk_keys = await rag_instance.text_chunks.get_all_keys()
        else:
            # Fallback: try to get keys from doc_status chunks_list
            all_chunk_keys = []
            all_docs_status = await rag_instance.doc_status.get_all()
            for doc_id, doc_status_data in all_docs_status.items():
                chunks_list = doc_status_data.get("chunks_list", [])
                all_chunk_keys.extend(chunks_list)
            # Remove duplicates
            all_chunk_keys = list(set(all_chunk_keys))
        
        stats["total_chunks"] = len(all_chunk_keys)
        
        logger.info(f"Starting full_doc_id migration for {stats['total_chunks']} chunks")
        
        # Build a mapping from file_path to doc_id
        file_path_to_doc_id = {}
        # Get all documents from doc_status (same logic as above)
        if hasattr(rag_instance.doc_status, "_data"):
            # JsonDocStatusStorage - access _data directly with lock
            async with rag_instance.doc_status._storage_lock:
                all_docs_status = dict(rag_instance.doc_status._data)
        elif hasattr(rag_instance.doc_status, "get_all"):
            all_docs_status = await rag_instance.doc_status.get_all()
        else:
            # Fallback: use pagination
            all_docs_status = {}
            page = 1
            page_size = 200
            while True:
                docs, total = await rag_instance.doc_status.get_docs_paginated(
                    status_filter=None, page=page, page_size=page_size
                )
                for doc_id, doc_status in docs:
                    if hasattr(doc_status, "__dict__"):
                        all_docs_status[doc_id] = doc_status.__dict__
                    else:
                        all_docs_status[doc_id] = doc_status
                if len(docs) < page_size:
                    break
                page += 1
        
        for doc_id, doc_status_data in all_docs_status.items():
            file_path = doc_status_data.get("file_path", "")
            if file_path and file_path != "unknown_source":
                file_path_to_doc_id[file_path] = doc_id
        
        # Process chunks in batches
        batch_size = 100
        for i in range(0, len(all_chunk_keys), batch_size):
            batch_keys = all_chunk_keys[i:i + batch_size]
            batch_chunks = await rag_instance.text_chunks.get_by_ids(batch_keys)
            
            for chunk_key, chunk_data in zip(batch_keys, batch_chunks):
                if not chunk_data:
                    continue
                
                # Check if chunk already has full_doc_id
                if chunk_data.get("full_doc_id"):
                    stats["chunks_with_full_doc_id"] += 1
                    continue
                
                # Try to find doc_id from file_path
                file_path = chunk_data.get("file_path", "")
                if not file_path or file_path == "unknown_source":
                    stats["chunks_skipped"] += 1
                    continue
                
                doc_id = file_path_to_doc_id.get(file_path)
                if doc_id:
                    # Update chunk with full_doc_id
                    chunk_data["full_doc_id"] = doc_id
                    await rag_instance.text_chunks.update(chunk_key, chunk_data)
                    stats["chunks_updated"] += 1
                else:
                    stats["chunks_skipped"] += 1
                    logger.warning(f"Could not find doc_id for chunk {chunk_key} with file_path {file_path}")
            
            # Log progress
            if (i + batch_size) % 1000 == 0:
                logger.info(f"Processed {min(i + batch_size, len(all_chunk_keys))}/{len(all_chunk_keys)} chunks")
        
        logger.info(f"full_doc_id migration completed: {stats}")
        return stats
        
    except Exception as e:
        logger.error(f"full_doc_id migration failed: {e}")
        stats["errors"].append(f"Migration failed: {str(e)}")
        return stats


async def run_full_migration(
    rag_instance,
    input_dir: str,
    minio_endpoint: str,
    minio_access_key: str,
    minio_secret_key: str,
    minio_bucket: str,
    minio_secure: bool = False,
    upload_to_minio: bool = True,
    ensure_full_doc_id: bool = True,
) -> Dict[str, Any]:
    """
    Run complete migration: upload to MinIO and ensure full_doc_id.
    
    Args:
        rag_instance: LightRAG instance
        input_dir: Directory containing original document files
        minio_endpoint: MinIO endpoint
        minio_access_key: MinIO access key
        minio_secret_key: MinIO secret key
        minio_bucket: MinIO bucket name
        minio_secure: Whether to use HTTPS
        upload_to_minio: Whether to upload documents to MinIO
        ensure_full_doc_id: Whether to ensure full_doc_id in chunks
        
    Returns:
        Dict with combined migration statistics
    """
    results = {
        "minio_migration": {},
        "full_doc_id_migration": {},
        "summary": {},
    }
    
    if upload_to_minio:
        logger.info("Starting MinIO migration...")
        results["minio_migration"] = await migrate_documents_to_minio(
            rag_instance,
            Path(input_dir),
            minio_endpoint,
            minio_access_key,
            minio_secret_key,
            minio_bucket,
            minio_secure,
        )
    
    if ensure_full_doc_id:
        logger.info("Starting full_doc_id migration...")
        results["full_doc_id_migration"] = await ensure_full_doc_id_in_chunks(
            rag_instance,
        )
    
    # Create summary
    results["summary"] = {
        "minio_documents_uploaded": results.get("minio_migration", {}).get("documents_uploaded", 0),
        "minio_documents_failed": results.get("minio_migration", {}).get("documents_failed", 0),
        "chunks_with_full_doc_id": results.get("full_doc_id_migration", {}).get("chunks_with_full_doc_id", 0),
        "chunks_updated": results.get("full_doc_id_migration", {}).get("chunks_updated", 0),
        "total_errors": len(results.get("minio_migration", {}).get("errors", [])) + len(results.get("full_doc_id_migration", {}).get("errors", [])),
    }
    
    logger.info(f"Full migration completed: {results['summary']}")
    return results

