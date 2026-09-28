#!/bin/bash
set -e

echo "=== Installing Backend Dependencies ==="
pip install --upgrade pip
pip install -r requirements.txt

echo "=== Installing Frontend Dependencies ==="
cd frontend
npm install

echo "=== Setup Complete! ==="
