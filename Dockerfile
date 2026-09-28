# Use official lightweight Python 3.11 image
FROM python:3.11-slim

# Install system dependencies needed for compiling C-extensions (PyMuPDF, etc.) and health checks
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    curl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Upgrade pip and install Python dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Copy backend application code and empty docs directory
COPY backend ./backend
RUN mkdir -p /app/docs

# Configure environment defaults for Google Cloud Run
ENV PYTHONUNBUFFERED=1 \
    PORT=8080

EXPOSE 8080

# Health check to ensure container is responsive
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD curl -f http://localhost:${PORT}/ || exit 1

# Start Uvicorn bound to 0.0.0.0 and the dynamically assigned Cloud Run $PORT
CMD ["sh", "-c", "exec uvicorn backend.app:app --host 0.0.0.0 --port ${PORT}"]
