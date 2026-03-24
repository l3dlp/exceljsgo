#!/bin/bash
set -e

# Go to project root
cd "$(dirname "$0")/.."

echo "Building Go backend..."
cd backend
go build -o ../bin/server .
cd ..

echo "Build complete! You can start the server with ./bin/server"
