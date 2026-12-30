from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
STATIC_DIR = BASE_DIR / "static"

app = FastAPI(title="ClipGenius AI")
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")

@app.get("/")
def home():
    return FileResponse(STATIC_DIR / "index.html")

@app.get("/health")
def health():
    return {"status": "ok"}

@app.post("/api/jobs")
def create_job():
    # Stage 1 only: the interface is ready, but video processing is not connected yet.
    return {
        "status": "not_configured",
        "message": "The ClipGenius AI processing engine will be added in the next stage."
    }
