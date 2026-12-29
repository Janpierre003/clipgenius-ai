import os, uuid, subprocess
from pathlib import Path
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

BASE = Path(__file__).resolve().parent.parent
UPLOADS = BASE / "uploads"
OUTPUTS = BASE / "outputs"
UPLOADS.mkdir(exist_ok=True)
OUTPUTS.mkdir(exist_ok=True)

app = FastAPI(title="ClipGenius AI")
app.mount("/static", StaticFiles(directory=BASE / "static"), name="static")

@app.get("/")
def home():
    return FileResponse(BASE / "static" / "index.html")

@app.get("/health")
def health():
    return {"status": "ok"}

@app.post("/api/upload")
async def upload_video(video: UploadFile = File(...)):
    suffix = Path(video.filename or "video.mp4").suffix.lower()
    if suffix not in {".mp4", ".mov", ".mkv", ".webm"}:
        raise HTTPException(400, "Upload an MP4, MOV, MKV, or WEBM video.")
    job_id = uuid.uuid4().hex
    destination = UPLOADS / f"{job_id}{suffix}"
    with destination.open("wb") as out:
        while chunk := await video.read(1024 * 1024):
            out.write(chunk)
    return {"job_id": job_id, "filename": destination.name,
            "message": "Upload complete. Connect an AI clipping provider to enable automatic highlight detection."}
