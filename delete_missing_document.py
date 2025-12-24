#!/usr/bin/env python3
"""
Script to find and delete a document by filename pattern.
This script finds documents matching the pattern and deletes them using the API.
"""
import requests
import json
import sys
import os
from pathlib import Path

# Load API key from .env file
env_file = Path(".env")
api_key = None
if env_file.exists():
    with open(env_file) as f:
        for line in f:
            if line.startswith("LIGHTRAG_API_KEY="):
                api_key = line.split("=", 1)[1].strip().strip('"').strip("'")
                break

if not api_key:
    print("Error: LIGHTRAG_API_KEY not found in .env file")
    sys.exit(1)

BASE_URL = "http://localhost:9621"
HEADERS = {"X-API-Key": api_key, "Content-Type": "application/json"}

def find_documents_by_pattern(pattern):
    """Find documents matching the filename pattern"""
    try:
        response = requests.get(f"{BASE_URL}/documents", headers=HEADERS, timeout=30)
        response.raise_for_status()
        data = response.json()
        
        matching_docs = []
        for status, docs in data.get("statuses", {}).items():
            for doc in docs:
                file_path = doc.get("file_path", "")
                if pattern.lower() in file_path.lower():
                    matching_docs.append({
                        "doc_id": doc.get("id"),
                        "file_path": file_path,
                        "status": status
                    })
        
        return matching_docs
    except Exception as e:
        print(f"Error finding documents: {e}")
        return []

def delete_document(doc_id):
    """Delete a document by ID"""
    try:
        payload = {"doc_ids": [doc_id], "delete_llm_cache": True}
        response = requests.delete(
            f"{BASE_URL}/documents/delete_document",
            headers=HEADERS,
            json=payload,
            timeout=60
        )
        response.raise_for_status()
        result = response.json()
        return result
    except Exception as e:
        print(f"Error deleting document {doc_id}: {e}")
        if hasattr(e, 'response') and e.response is not None:
            print(f"Response: {e.response.text}")
        return None

if __name__ == "__main__":
    pattern = "1310-club-leadership-handbook"
    print(f"Searching for documents matching: {pattern}")
    
    matching_docs = find_documents_by_pattern(pattern)
    
    if not matching_docs:
        print(f"No documents found matching pattern: {pattern}")
        sys.exit(0)
    
    print(f"\nFound {len(matching_docs)} matching document(s):")
    for doc in matching_docs:
        print(f"  - doc_id: {doc['doc_id']}, file_path: {doc['file_path']}, status: {doc['status']}")
    
    # Delete all matching documents
    for doc in matching_docs:
        print(f"\nDeleting document: {doc['doc_id']} ({doc['file_path']})...")
        result = delete_document(doc['doc_id'])
        if result:
            print(f"  Status: {result.get('status')}")
            print(f"  Message: {result.get('message')}")
        else:
            print(f"  Failed to delete document {doc['doc_id']}")
    
    print("\nDone!")

