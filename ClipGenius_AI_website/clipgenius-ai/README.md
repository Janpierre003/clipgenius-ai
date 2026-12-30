# ClipGenius AI — Stage 3

Adds server-side speech transcription using faster-whisper and transcript-based highlight suggestions.

## Render configuration
Keep Root Directory: `ClipGenius_AI_website/clipgenius-ai`
Build Command: `pip install -r requirements.txt`
Start Command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`

`apt.txt` asks Render's native environment to install FFmpeg. Confirm the service uses a Render environment/buildpack that supports apt.txt. If FFmpeg is unavailable, processing will fail with a clear job error.

## Environment variables
- `WHISPER_MODEL=tiny` (default; use `base` for potentially better transcription at greater CPU/RAM cost)
- `MAX_UPLOAD_MB=10240` (application-level limit only; does not override Render proxy limits)
- `CLIPGENIUS_UPLOAD_DIR=/tmp/clipgenius_uploads`
- `CLIPGENIUS_WORK_DIR=/tmp/clipgenius_work`

## Important limitations
- Whisper runs locally on CPU and can be slow; the first run downloads its model.
- Highlight suggestions use simple transcript keyword/word-count heuristics. They are not semantic AI ranking and may need manual review.
- This stage does not render clips, captions, vertical reframing or downloads.
- Jobs are kept in memory and temporary files are stored on ephemeral disk. Restarts/redeploys can lose jobs and uploads.
- The 10 GB setting is not a guarantee of 10 GB uploads. Production large uploads need resumable direct-to-object-storage uploads.
- Use only video you have rights to process.
