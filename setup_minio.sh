#!/bin/bash
# Setup script for MinIO bucket initialization

set -e

echo "Setting up MinIO bucket for LightRAG..."

# Default values
MINIO_ENDPOINT="${MINIO_ENDPOINT:-localhost:9000}"
MINIO_ACCESS_KEY="${MINIO_ACCESS_KEY:-minioadmin}"
MINIO_SECRET_KEY="${MINIO_SECRET_KEY:-minioadmin}"
MINIO_BUCKET="${MINIO_BUCKET:-lightrag-documents}"
MINIO_SECURE="${MINIO_SECURE:-false}"

# Check if mc (MinIO Client) is installed
if ! command -v mc &> /dev/null; then
    echo "MinIO Client (mc) not found. Installing..."
    
    # Detect OS
    if [[ "$OSTYPE" == "darwin"* ]]; then
        # macOS
        if command -v brew &> /dev/null; then
            brew install minio/stable/mc
        else
            echo "Please install Homebrew first, or install mc manually from https://min.io/docs/minio/linux/reference/minio-mc.html"
            exit 1
        fi
    elif [[ "$OSTYPE" == "linux-gnu"* ]]; then
        # Linux
        wget https://dl.min.io/client/mc/release/linux-amd64/mc -O /usr/local/bin/mc
        chmod +x /usr/local/bin/mc
    else
        echo "Please install MinIO Client manually from https://min.io/docs/minio/linux/reference/minio-mc.html"
        exit 1
    fi
fi

# Configure MinIO alias
ALIAS_NAME="lightrag-minio"
PROTOCOL="http"
if [ "$MINIO_SECURE" = "true" ]; then
    PROTOCOL="https"
fi

echo "Configuring MinIO alias..."
mc alias set $ALIAS_NAME $PROTOCOL://$MINIO_ENDPOINT $MINIO_ACCESS_KEY $MINIO_SECRET_KEY || {
    echo "Failed to configure MinIO alias. Make sure MinIO is running."
    exit 1
}

# Create bucket if it doesn't exist
echo "Creating bucket '$MINIO_BUCKET' if it doesn't exist..."
mc mb $ALIAS_NAME/$MINIO_BUCKET --ignore-existing || {
    echo "Failed to create bucket. It may already exist."
}

# Set bucket policy to allow read access (for presigned URLs)
echo "Setting bucket policy..."
mc anonymous set download $ALIAS_NAME/$MINIO_BUCKET || {
    echo "Note: Bucket policy setting may have failed, but this is optional."
}

echo ""
echo "MinIO setup complete!"
echo "Bucket: $MINIO_BUCKET"
echo "Endpoint: $PROTOCOL://$MINIO_ENDPOINT"
echo ""
echo "You can access MinIO Console at: http://localhost:9001"
echo "Default credentials: minioadmin / minioadmin"
echo ""
echo "To test the setup, run:"
echo "  mc ls $ALIAS_NAME/$MINIO_BUCKET"

