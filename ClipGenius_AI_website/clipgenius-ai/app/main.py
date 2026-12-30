import os
import uuid
from pathlib import Path
from typing import Dict, Any

from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles

APP_DIR = Path(__file__).resolve().parent.parent
STATIC_DIR = APP_DIR / "static"
UPLOAD_DIR = Path(os.getenv("CLIPGENIUS_UPLOAD_DIR", "/tmp/clipgenius_uploads"))
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

MAX_UPLOAD_BYTES = int(os.getenv("MAX_UPLOAD_MB", "10240")) * 1024 * 1024
CHUNK_SIZE = 1024 * 1024

app = FastAPI(title="ClipGenius AI")
app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")

# This in-memory registry is suitable for this first upload milestone.
# It resets when the service restarts; persistent job storage comes later.
jobs: Dict[str, Dict[str, Any]] = {}

ALLOWED_EXTENSIONS = {".mp4", ".mov", ".m4v", ".webm", ".mkv"}
ALLOWED_CONTENT_TYPES = {
    "video/mp4", "video/quicktime", "video/webm",
    "video/x-matroska", "application/octet-stream"
}

@app.get("/", response_class=HTMLResponse)
async def home():
    return FileResponse(STATIC_DIR / "index.html")

@app.get("/api/health")
async def health():
    return {"status": "ok", "service": "ClipGenius AI", "stage": 2}

@app.post("/api/jobs")
async def create_job(
    video: UploadFile = File(...),
    clip_count: int = 5,
    clip_duration: int = 30,
):
    if clip_count not in {3, 5, 10, 20}:
        raise HTTPException(status_code=400, detail="Choose 3, 5, 10, or 20 clips.")
    if clip_duration not in {15, 30, 45, 60, 90}:
        raise HTTPException(status_code=400, detail="Choose a supported clip length.")

    filename = Path(video.filename or "upload").name
    suffix = Path(filename).suffix.lower()
    if suffix not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Unsupported video format. Please upload MP4, MOV, M4V, WEBM, or MKV."
        )
    if video.content_type and video.content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(status_code=400, detail="The uploaded file does not appear to be a video.")

    job_id = uuid.uuid4().hex
    destination = UPLOAD_DIR / f"{job_id}{suffix}"
    total = 0

    try:
        with destination.open("wb") as output:
            while True:
                chunk = await video.read(CHUNK_SIZE)
                if not chunk:
                    break
                total += len(chunk)
                if total > MAX_UPLOAD_BYTES:
                    output.close()
                    destination.unlink(missing_ok=True)
                    raise HTTPException(
                        status_code=413,
                        detail=f"Video is too large. The current upload limit is {MAX_UPLOAD_BYTES // (1024 * 1024)} MB."
                    )
                output.write(chunk)
    except HTTPException:
        raise
    except Exception:
        destination.unlink(missing_ok=True)
        raise HTTPException(status_code=500, detail="Upload failed. Please try again.")
    finally:
        await video.close()

    if total == 0:
        destination.unlink(missing_ok=True)
        raise HTTPException(status_code=400, detail="The uploaded file is empty.")

    jobs[job_id] = {
        "job_id": job_id,
        "status": "uploaded",
        "original_filename": filename,
        "size_bytes": total,
        "clip_count": clip_count,
        "clip_duration_seconds": clip_duration,
        "message": "Video received successfully. AI clip generation is the next development step."
    }

    return jobs[job_id]

@app.get("/api/jobs/{job_id}")
async def get_job(job_id: str):
    job = jobs.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found. The service may have restarted.")
    return job
