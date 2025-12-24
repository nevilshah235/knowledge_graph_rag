#!/usr/bin/env python3
"""
Script to upload a file to MinIO for a specific document.
Usage: python upload_to_minio.py <doc_id> <file_path> [minio_object_name]
"""
import sys
import os
from pathlib import Path
from minio import Minio
from minio.error import S3Error
import time

# MinIO configuration
MINIO_ENDPOINT = os.getenv("MINIO_ENDPOINT", "minio:9000")
MINIO_ACCESS_KEY = os.getenv("MINIO_ACCESS_KEY", "minioadmin")
MINIO_SECRET_KEY = os.getenv("MINIO_SECRET_KEY", "minioadmin")
MINIO_BUCKET = os.getenv("MINIO_BUCKET", "lightrag-documents")
MINIO_SECURE = os.getenv("MINIO_SECURE", "false").lower() == "true"

def upload_file_to_minio(doc_id: str, file_path: str, object_name: str = None):
    """Upload a file to MinIO for a specific document."""
    if not os.path.exists(file_path):
        print(f"Error: File not found: {file_path}")
        return False
    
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
        print(f"Created bucket: {MINIO_BUCKET}")
    
    # Determine object name
    if not object_name:
        filename = Path(file_path).name
        object_name = f"{doc_id}/{filename}"
    
    print(f"Uploading {file_path} to MinIO as {object_name}...")
    
    # Upload with retry logic
    max_retries = 5
    for attempt in range(max_retries):
        try:
            file_stat = os.stat(file_path)
            with open(file_path, "rb") as file_data:
                minio_client.put_object(
                    MINIO_BUCKET,
                    object_name,
                    file_data,
                    file_stat.st_size,
                    content_type="application/octet-stream",
                )
            print(f"✅ Successfully uploaded: {object_name}")
            return True
        except S3Error as e:
            if attempt < max_retries - 1:
                wait_time = (attempt + 1) * 2
                print(f"⚠️  Upload attempt {attempt + 1} failed: {e}, retrying in {wait_time}s...")
                time.sleep(wait_time)
            else:
                print(f"❌ Upload failed after {max_retries} attempts: {e}")
                return False
        except Exception as e:
            print(f"❌ Error: {e}")
            return False
    
    return False

if __name__ == "__main__":
    if len(sys.argv) < 3:
        print("Usage: python upload_to_minio.py <doc_id> <file_path> [object_name]")
        print("\nExample:")
        print("  python upload_to_minio.py doc-123 /path/to/file.pdf")
        print("  python upload_to_minio.py doc-123 /path/to/file.pdf doc-123/custom-name.pdf")
        sys.exit(1)
    
    doc_id = sys.argv[1]
    file_path = sys.argv[2]
    object_name = sys.argv[3] if len(sys.argv) > 3 else None
    
    success = upload_file_to_minio(doc_id, file_path, object_name)
    sys.exit(0 if success else 1)

