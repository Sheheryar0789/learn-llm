import sys
import traceback
from pathlib import Path

# Add project root directory to sys.path so all backend imports resolve cleanly
ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

try:
    # Import the primary FastAPI application
    from backend.app import app
except Exception as e:
    # Fail-safe handler to prevent opaque Vercel 500 FUNCTION_INVOCATION_FAILED screens
    from fastapi import FastAPI
    from fastapi.responses import JSONResponse

    err_trace = traceback.format_exc()
    print(f"[FATAL STARTUP ERROR]\n{err_trace}", file=sys.stderr)

    app = FastAPI(title="Learn LLM Diagnostic Fallback")

    @app.api_route("/{path_name:path}", methods=["GET", "POST", "PUT", "DELETE", "OPTIONS", "HEAD"])
    def diagnostic_fallback(path_name: str = ""):
        return JSONResponse(
            status_code=500,
            content={
                "status": "error",
                "code": "STARTUP_EXCEPTION",
                "message": "The backend encountered an error during module initialization on Vercel.",
                "error": str(e),
                "traceback": err_trace.splitlines()
            }
        )
