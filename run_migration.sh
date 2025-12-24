#!/bin/bash

# Script to run the migration endpoint
# This will upload existing documents to MinIO and ensure full_doc_id is present in chunks

API_URL="${API_URL:-http://localhost:9621}"
ENDPOINT="${API_URL}/api/documents/migrate"

# Check if token is provided
if [ -z "$TOKEN" ]; then
    echo "Error: TOKEN environment variable is required"
    echo "Usage: TOKEN=your_jwt_token ./run_migration.sh"
    echo "Or: TOKEN=your_jwt_token API_URL=http://localhost:9621 ./run_migration.sh"
    exit 1
fi

echo "Running migration..."
echo "Endpoint: $ENDPOINT"
echo ""

# Run migration with both options enabled
response=$(curl -s -X POST "$ENDPOINT" \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer $TOKEN" \
    -d '{
        "upload_to_minio": true,
        "ensure_full_doc_id": true
    }')

echo "Response:"
echo "$response" | python3 -m json.tool 2>/dev/null || echo "$response"
echo ""
echo "Migration started in background. Check logs for progress:"
echo "  docker compose logs -f lightrag"

