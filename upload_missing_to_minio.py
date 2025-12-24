#!/usr/bin/env python3
"""
Script to upload missing files from local storage to MinIO.
Matches files by filename with document records.
"""
import asyncio
import os
import sys
from pathlib import Path

# Add the project root to the path
sys.path.insert(0, str(Path(__file__).parent))

from minio import Minio
from minio.error import S3Error
from lightrag.api.config import (
    MINIO_ENDPOINT,
    MINIO_ACCESS_KEY,
    MINIO_SECRET_KEY,
    MINIO_BUCKET,
    MINIO_SECURE,
)


async def upload_missing_files():
    """Upload files from __enqueued__ directory to MinIO"""
    from lightrag.lightrag import LightRAG
    from lightrag.utils_logger import setup_logger
    
    logger = setup_logger()
    
    # Initialize LightRAG to access storage
    rag = LightRAG()
    await rag.ainit()
    
    # Initialize MinIO client
    minio_client = Minio(
        MINIO_ENDPOINT,
        access_key=MINIO_ACCESS_KEY,
        secret_key=MINIO_SECRET_KEY,
        secure=MINIO_SECURE,
    )
    
    # Ensure bucket exists
    if not minio_client.bucket_exists(MINIO_BUCKET):
        minio_client.make_bucket(MINIO_BUCKET)
        logger.info(f"Created bucket: {MINIO_BUCKET}")
    
    # Find all PDF files in __enqueued__ directory
    input_dir = Path("/app/data/inputs")
    enqueued_dir = input_dir / "__enqueued__"
    
    if not enqueued_dir.exists():
        logger.warning(f"Directory not found: {enqueued_dir}")
        return
    
    pdf_files = list(enqueued_dir.glob("*.pdf"))
    logger.info(f"Found {len(pdf_files)} PDF files in {enqueued_dir}")
    
    uploaded_count = 0
    skipped_count = 0
    error_count = 0
    
    for file_path in pdf_files:
        filename = file_path.name
        logger.info(f"Processing: {filename}")
        
        # Find document by filename
        doc_status = await rag.doc_status.get_doc_by_file_path(filename)
        if not doc_status:
            logger.warning(f"  No document found for {filename}, skipping")
            skipped_count += 1
            continue
        
        # Get doc_id
        if isinstance(doc_status, dict):
            doc_id = doc_status.get("_id") or doc_status.get("id")
        else:
            doc_id = getattr(doc_status, "_id", None) or getattr(doc_status, "id", None)
        
        if not doc_id:
            logger.warning(f"  Could not get doc_id for {filename}, skipping")
            skipped_count += 1
            continue
        
        # Check if already in MinIO
        object_name = f"{doc_id}/{filename}"
        try:
            minio_client.stat_object(MINIO_BUCKET, object_name)
            logger.info(f"  Already in MinIO: {object_name}, skipping")
            skipped_count += 1
            continue
        except S3Error as e:
            if e.code != "NoSuchKey":
                logger.error(f"  Error checking MinIO for {object_name}: {e}")
                error_count += 1
                continue
        
        # Upload to MinIO
        try:
            file_stat = file_path.stat()
            with open(file_path, "rb") as file_data:
                minio_client.put_object(
                    MINIO_BUCKET,
                    object_name,
                    file_data,
                    file_stat.st_size,
                    content_type="application/pdf",
                )
            logger.info(f"  ✓ Uploaded to MinIO: {object_name} ({file_stat.st_size} bytes)")
            uploaded_count += 1
            
            # Delete local file after successful upload
            try:
                file_path.unlink()
                logger.info(f"  ✓ Deleted local file: {filename}")
            except Exception as delete_error:
                logger.warning(f"  Failed to delete local file {filename}: {delete_error}")
                
        except Exception as e:
            logger.error(f"  ✗ Error uploading {filename} to MinIO: {e}")
            error_count += 1
    
    logger.info(f"\n=== Summary ===")
    logger.info(f"Uploaded: {uploaded_count}")
    logger.info(f"Skipped: {skipped_count}")
    logger.info(f"Errors: {error_count}")
    logger.info(f"Total: {len(pdf_files)}")


if __name__ == "__main__":
    asyncio.run(upload_missing_files())

