#!/bin/bash
# Stop any existing servers on wake up
pkill -f "uvicorn backend.app:app" || true
pkill -f "vite" || true

echo "Starting Learn LLM Backend..."
nohup uvicorn backend.app:app --host 0.0.0.0 --port 8000 > /tmp/backend.log 2>&1 &

echo "Starting Learn LLM Frontend..."
cd frontend
nohup npm run dev -- --host 0.0.0.0 > /tmp/frontend.log 2>&1 &

echo "Services started in background! Check /tmp/backend.log and /tmp/frontend.log for output."
