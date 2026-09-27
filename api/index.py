import sys
from pathlib import Path

# Add project root directory to sys.path so all backend imports resolve cleanly
ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

# Import the FastAPI application
from backend.app import app

# Vercel's Python runtime natively runs ASGI applications named `app`
