import os
import uuid
import subprocess
import threading
from pathlib import Path
from typing import Dict, Any, List

from fastapi import FastAPI, File, UploadFile, HTTPException, BackgroundTasks
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles

APP_DIR = Path(__file__).resolve().parent.parent
STATIC_DIR = APP_DIR / "static"
UPLOAD_DIR = Path(os.getenv("CLIPGENIUS_UPLOAD_DIR", "/tmp/clipgenius_uploads"))
WORK_DIR = Path(os.getenv("CLIPGENIUS_WORK_DIR", "/tmp/clipgenius_work"))
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
WORK_DIR.mkdir(parents=True, exist_ok=True)

MAX_UPLOAD_BYTES = int(os.getenv("MAX_UPLOAD_MB", "10240")) * 1024 * 1024
CHUNK_SIZE = 1024 * 1024
WHISPER_MODEL = os.getenv("WHISPER_MODEL", "tiny")
jobs: Dict[str, Dict[str, Any]] = {}
jobs_lock = threading.Lock()
model_instance = None
model_lock = threading.Lock()

ALLOWED_EXTENSIONS = {".mp4", ".mov", ".m4v", ".webm", ".mkv"}
ALLOWED_CONTENT_TYPES = {
    "video/mp4", "video/quicktime", "video/webm",
    "video/x-matroska", "application/octet-stream"
}

app = FastAPI(title="ClipGenius AI")
app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")

@app.get("/", response_class=HTMLResponse)
async def home():
    return FileResponse(STATIC_DIR / "index.html")

@app.get("/api/health")
async def health():
    return {"status": "ok", "service": "ClipGenius AI", "stage": 3}

def get_whisper_model():
    global model_instance
    with model_lock:
        if model_instance is None:
            from faster_whisper import WhisperModel
            # CPU/int8 keeps memory use lower on typical web instances.
            model_instance = WhisperModel(WHISPER_MODEL, device="cpu", compute_type="int8")
        return model_instance

def score_text(text: str) -> float:
    """Simple transparent first-pass heuristic, not an LLM judgement."""
    lower = text.lower()
    terms = [
        "important", "secret", "amazing", "crazy", "unbelievable", "never",
        "best", "worst", "mistake", "problem", "solution", "remember",
        "tip", "trick", "why", "how", "finally", "love", "hate", "wow",
        "shocking", "surprise", "actually", "incredible"
    ]
    score = sum(1.0 for term in terms if term in lower)
    score += min(text.count("!"), 3) * 0.8
    score += min(text.count("?"), 2) * 0.4
    if len(text.split()) >= 12:
        score += 0.5
    return score

def create_highlights(segments: List[Dict[str, Any]], wanted: int, duration: int):
    if not segments:
        return []
    # Create candidate windows anchored at transcript segment starts.
    total_end = max(float(s["end"]) for s in segments)
    window = min(float(duration), max(8.0, total_end))
    candidates = []
    step = max(5.0, window * 0.5)
    start = 0.0
    while start < total_end:
        end = min(start + window, total_end)
        selected = [s for s in segments if float(s["start"]) < end and float(s["end"]) > start]
        if selected and end - start >= min(5.0, window * 0.5):
            text = " ".join(s["text"] for s in selected).strip()
            # Prefer windows with informative language and a reasonable amount of speech.
            words = len(text.split())
            score = sum(score_text(s["text"]) for s in selected)
            score += min(words / 35.0, 2.0)
            if words:
                candidates.append({
                    "start": round(start, 2),
                    "end": round(end, 2),
                    "score": round(score, 2),
                    "transcript_excerpt": text[:500]
                })
        start += step
    candidates.sort(key=lambda x: x["score"], reverse=True)
    chosen = []
    for item in candidates:
        # Avoid selecting heavily overlapping suggestions.
        if all(item["end"] <= c["start"] or item["start"] >= c["end"] for c in chosen):
            chosen.append(item)
        if len(chosen) >= wanted:
            break
    chosen.sort(key=lambda x: x["start"])
    return chosen

def process_video(job_id: str, video_path: str):
    try:
        with jobs_lock:
            jobs[job_id]["status"] = "extracting_audio"
            jobs[job_id]["message"] = "Extracting audio from your video."
        audio_path = WORK_DIR / f"{job_id}.wav"
        command = [
            "ffmpeg", "-y", "-i", video_path, "-vn", "-ac", "1",
            "-ar", "16000", "-c:a", "pcm_s16le", str(audio_path)
        ]
        completed = subprocess.run(command, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        if completed.returncode != 0 or not audio_path.exists():
            raise RuntimeError("FFmpeg could not read this video or extract its audio.")

        with jobs_lock:
            jobs[job_id]["status"] = "transcribing"
            jobs[job_id]["message"] = f"Transcribing speech with the Whisper {WHISPER_MODEL} model. This can take a while."
        model = get_whisper_model()
        segments_iter, info = model.transcribe(str(audio_path), vad_filter=True, beam_size=1)
        transcript_segments = []
        for seg in segments_iter:
            transcript_segments.append({
                "start": round(float(seg.start), 2),
                "end": round(float(seg.end), 2),
                "text": seg.text.strip()
            })
        transcript = " ".join(s["text"] for s in transcript_segments).strip()
        with jobs_lock:
            count = jobs[job_id]["clip_count"]
            duration = jobs[job_id]["clip_duration_seconds"]
        highlights = create_highlights(transcript_segments, count, duration)
        with jobs_lock:
            jobs[job_id].update({
                "status": "analysis_complete",
                "message": "Transcription and first-pass highlight suggestions are ready.",
                "language": getattr(info, "language", None),
                "duration_seconds": getattr(info, "duration", None),
                "transcript": transcript,
                "transcript_segments": transcript_segments,
                "highlights": highlights
            })
    except Exception as exc:
        with jobs_lock:
            if job_id in jobs:
                jobs[job_id]["status"] = "failed"
                jobs[job_id]["message"] = str(exc)
    finally:
        try:
            Path(video_path).unlink(missing_ok=True)
        except Exception:
            pass
        try:
            (WORK_DIR / f"{job_id}.wav").unlink(missing_ok=True)
        except Exception:
            pass

@app.post("/api/jobs")
async def create_job(
    background_tasks: BackgroundTasks,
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
        raise HTTPException(status_code=400, detail="Unsupported format. Upload MP4, MOV, M4V, WEBM, or MKV.")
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
                    destination.unlink(missing_ok=True)
                    raise HTTPException(status_code=413, detail=f"File exceeds the application limit of {MAX_UPLOAD_BYTES // (1024*1024)} MB.")
                output.write(chunk)
    except HTTPException:
        raise
    except Exception:
        destination.unlink(missing_ok=True)
        raise HTTPException(status_code=500, detail="Upload failed.")
    finally:
        await video.close()
    if total == 0:
        destination.unlink(missing_ok=True)
        raise HTTPException(status_code=400, detail="The uploaded file is empty.")

    with jobs_lock:
        jobs[job_id] = {
            "job_id": job_id, "status": "queued",
            "original_filename": filename, "size_bytes": total,
            "clip_count": clip_count, "clip_duration_seconds": clip_duration,
            "message": "Video received. Processing will begin shortly."
        }
    background_tasks.add_task(process_video, job_id, str(destination))
    return {"job_id": job_id, "status": "queued", "message": "Video uploaded. Transcription and highlight analysis have started."}

@app.get("/api/jobs/{job_id}")
async def get_job(job_id: str):
    with jobs_lock:
        job = jobs.get(job_id)
        if not job:
            raise HTTPException(status_code=404, detail="Job not found. Jobs are stored temporarily and reset when the service restarts.")
        return dict(job)
