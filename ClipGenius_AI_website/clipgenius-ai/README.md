# ClipGenius AI

Turns long videos into short vertical clips with captions. All video and speech processing runs in the visitor's browser; the server only delivers the page.

## Files
- `static/index.html` - the page, audio reading and clip rendering (ffmpeg.wasm)
- `static/speech.js` - shares listening between several workers, and fast mode
- `static/transcribe-worker.js` - speech to text (Whisper via Transformers.js)
- `static/highlights.js` - free, rule-based choice of the best moments
- `static/links.js` - recognises pasted links
- `static/track.js` - follows the person talking (MediaPipe Face Landmarker)
- `static/editor.js` - clip editor and quick-post panel
- `static/captions.js` - word-by-word captions
- `static/ffmpeg-worker-files/` - needed by the video engine, do not delete
- `app/main.py` - small web server

## Render configuration
- Root Directory: `ClipGenius_AI_website/clipgenius-ai`
- Build Command: `pip install -r requirements.txt`
- Start Command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- Health check: `/health`
- Optional environment variable `GOOGLE_API_KEY`: lets shared Google Drive videos load from a pasted link. Limit the key to this website and to the Google Drive API. Never put it in this repository.

## Limitations
- The video engine and speech model download from public servers on first use.
- Speed depends on the visitor's computer. Desktop Chrome works best.
- Highlights come from fixed rules (strongest in English), not a language model.
- Captions can contain mistakes, so check clips before posting.
- Face tracking can miss small, turned or covered faces, and people who talk over each other.
