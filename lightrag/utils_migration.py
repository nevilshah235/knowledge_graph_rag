"""
Migration utility for backfilling page numbers in existing chunks.

This script helps migrate existing LightRAG data to include page numbers
for PDF documents that were processed before page number tracking was added.
"""

import asyncio
import logging
from pathlib import Path
from typing import Optional, List, Dict, Any
from lightrag.utils import logger
from lightrag.base import BaseKVStorage, BaseVectorDBStorage

logger = logging.getLogger(__name__)


async def migrate_chunks_with_page_numbers(
    rag_instance,
    strategy: str = "estimate",
    reprocess_pdfs: bool = False,
    input_dir: Optional[Path] = None,
) -> Dict[str, Any]:
    """
    Migrate existing chunks to include page numbers.
    
    Args:
        rag_instance: LightRAG instance with initialized storages
        strategy: Migration strategy - "reprocess" (most accurate), "estimate" (faster), or "mark" (manual review)
        reprocess_pdfs: If True and strategy is "reprocess", re-extract PDFs to get page boundaries
        input_dir: Directory containing original PDF files (required for reprocess strategy)
        
    Returns:
        Dict with migration statistics
    """
    stats = {
        "total_chunks": 0,
        "chunks_with_page_numbers": 0,
        "chunks_updated": 0,
        "chunks_marked_for_review": 0,
        "errors": 0,
    }
    
    try:
        # Get all chunks from storage
        if not hasattr(rag_instance, "text_chunks") or rag_instance.text_chunks is None:
            logger.error("text_chunks storage not available")
            return stats
        
        # Get all chunk keys
        all_chunk_keys = await rag_instance.text_chunks.get_all_keys()
        stats["total_chunks"] = len(all_chunk_keys)
        
        logger.info(f"Starting migration for {stats['total_chunks']} chunks using strategy: {strategy}")
        
        # Process chunks in batches
        batch_size = 100
        for i in range(0, len(all_chunk_keys), batch_size):
            batch_keys = all_chunk_keys[i:i + batch_size]
            batch_chunks = await rag_instance.text_chunks.get_by_ids(batch_keys)
            
            for chunk_key, chunk_data in zip(batch_keys, batch_chunks):
                if not chunk_data:
                    continue
                
                # Check if chunk already has page numbers
                if "page_number" in chunk_data or "page_numbers" in chunk_data:
                    stats["chunks_with_page_numbers"] += 1
                    continue
                
                # Get file path and doc_id
                file_path = chunk_data.get("file_path", "")
                full_doc_id = chunk_data.get("full_doc_id", "")
                
                if not file_path or file_path == "unknown_source":
                    # No file path, can't determine page numbers
                    if strategy == "mark":
                        chunk_data["page_number"] = "needs_review"
                        await rag_instance.text_chunks.update_by_id(chunk_key, chunk_data)
                        stats["chunks_marked_for_review"] += 1
                    continue
                
                # Check if it's a PDF
                if not file_path.lower().endswith(".pdf"):
                    # Not a PDF, page numbers don't apply
                    continue
                
                try:
                    if strategy == "reprocess" and reprocess_pdfs:
                        # Re-extract PDF to get page boundaries
                        page_numbers = await _reprocess_pdf_for_page_numbers(
                            file_path, chunk_data, input_dir
                        )
                        if page_numbers:
                            if isinstance(page_numbers, list):
                                chunk_data["page_numbers"] = page_numbers
                            else:
                                chunk_data["page_number"] = page_numbers
                            await rag_instance.text_chunks.update_by_id(chunk_key, chunk_data)
                            stats["chunks_updated"] += 1
                    elif strategy == "estimate":
                        # Estimate page numbers based on chunk_order_index
                        page_number = await _estimate_page_number_from_chunk(
                            chunk_data, rag_instance, full_doc_id
                        )
                        if page_number:
                            chunk_data["page_number"] = page_number
                            await rag_instance.text_chunks.update_by_id(chunk_key, chunk_data)
                            stats["chunks_updated"] += 1
                    elif strategy == "mark":
                        # Mark for manual review
                        chunk_data["page_number"] = "needs_review"
                        await rag_instance.text_chunks.update_by_id(chunk_key, chunk_data)
                        stats["chunks_marked_for_review"] += 1
                except Exception as e:
                    logger.error(f"Error processing chunk {chunk_key}: {e}")
                    stats["errors"] += 1
                    
            # Log progress
            if (i + batch_size) % 1000 == 0:
                logger.info(f"Processed {min(i + batch_size, len(all_chunk_keys))}/{len(all_chunk_keys)} chunks")
        
        logger.info(f"Migration completed: {stats}")
        return stats
        
    except Exception as e:
        logger.error(f"Migration failed: {e}")
        stats["errors"] += 1
        return stats


async def _reprocess_pdf_for_page_numbers(
    file_path: str,
    chunk_data: Dict[str, Any],
    input_dir: Optional[Path],
) -> Optional[int | List[int]]:
    """Re-process PDF to extract page boundaries and determine page number for chunk."""
    try:
        from lightrag.api.routers.document_routes import _extract_pdf_pypdf
        
        if not input_dir:
            logger.warning(f"Input directory not provided, cannot reprocess {file_path}")
            return None
        
        pdf_path = Path(input_dir) / file_path
        if not pdf_path.exists():
            logger.warning(f"PDF file not found: {pdf_path}")
            return None
        
        # Read PDF file
        with open(pdf_path, "rb") as f:
            pdf_bytes = f.read()
        
        # Extract with page boundaries
        result = _extract_pdf_pypdf(pdf_bytes)
        if not isinstance(result, dict) or "page_boundaries" not in result:
            return None
        
        page_boundaries = result["page_boundaries"]
        content = result["content"]
        
        # Find chunk position in content and determine page number
        chunk_content = chunk_data.get("content", "")
        chunk_start = content.find(chunk_content)
        
        if chunk_start == -1:
            return None
        
        chunk_end = chunk_start + len(chunk_content)
        
        # Find which pages this chunk spans
        pages = []
        for boundary in page_boundaries:
            page_start = boundary["start_char"]
            page_end = boundary["end_char"]
            page_num = boundary["page"]
            
            if chunk_start < page_end and chunk_end > page_start:
                pages.append(page_num)
        
        if not pages:
            return None
        elif len(pages) == 1:
            return pages[0]
        else:
            return sorted(pages)
            
    except Exception as e:
        logger.error(f"Error reprocessing PDF {file_path}: {e}")
        return None


async def _estimate_page_number_from_chunk(
    chunk_data: Dict[str, Any],
    rag_instance,
    full_doc_id: str,
) -> Optional[int]:
    """Estimate page number based on chunk_order_index and document statistics."""
    try:
        chunk_order_index = chunk_data.get("chunk_order_index", 0)
        
        # Get document data to estimate pages
        doc_data = await rag_instance.full_docs.get_by_id(full_doc_id)
        if not doc_data:
            return None
        
        content = doc_data.get("content", "")
        if not content:
            return None
        
        # Estimate: assume ~2000 characters per page on average
        # This is a rough estimate and may not be accurate
        estimated_chars_per_page = 2000
        estimated_page = (chunk_order_index * estimated_chars_per_page) // len(content) * estimated_chars_per_page
        
        # More accurate: use chunk token size to estimate
        chunk_tokens = chunk_data.get("tokens", 0)
        # Assume ~250 tokens per page (rough estimate)
        estimated_tokens_per_page = 250
        estimated_page = max(1, (chunk_order_index * estimated_tokens_per_page) // estimated_tokens_per_page)
        
        return estimated_page
        
    except Exception as e:
        logger.error(f"Error estimating page number: {e}")
        return None


async def run_migration(
    rag_instance,
    strategy: str = "estimate",
    reprocess_pdfs: bool = False,
    input_dir: Optional[str] = None,
):
    """
    Main entry point for running the migration.
    
    Usage:
        from lightrag.utils_migration import run_migration
        await run_migration(rag, strategy="estimate", input_dir="/path/to/inputs")
    """
    input_path = Path(input_dir) if input_dir else None
    stats = await migrate_chunks_with_page_numbers(
        rag_instance,
        strategy=strategy,
        reprocess_pdfs=reprocess_pdfs,
        input_dir=input_path,
    )
    
    print(f"\nMigration Statistics:")
    print(f"  Total chunks: {stats['total_chunks']}")
    print(f"  Already had page numbers: {stats['chunks_with_page_numbers']}")
    print(f"  Chunks updated: {stats['chunks_updated']}")
    print(f"  Chunks marked for review: {stats['chunks_marked_for_review']}")
    print(f"  Errors: {stats['errors']}")
    
    return stats

