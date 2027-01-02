import os
from pathlib import Path
from fastapi import FastAPI
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

BASE_DIR = Path(__file__).resolve().parent.parent
STATIC_DIR = BASE_DIR / "static"

app = FastAPI(title="ClipGenius AI")
app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")

@app.get("/")
async def home(): return FileResponse(STATIC_DIR / "index.html")

# The Google key is visible to visitors by design, so it must be limited to this
# website and to the Google Drive API in the Google Cloud settings.
@app.get("/api/config")
async def config(): return JSONResponse({"googleKey": os.getenv("GOOGLE_API_KEY", "")})

@app.get("/health")
@app.get("/api/health")
async def health(): return JSONResponse({"status": "ok", "processing": "browser-side"})
