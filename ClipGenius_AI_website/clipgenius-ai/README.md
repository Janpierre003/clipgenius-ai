# ClipGenius AI — Stage 1

This is the Stage 1 interface update. It adds:
- Upload-video and paste-URL modes
- Clip count choices (3, 5, 10, 20)
- Clip length choices (15, 30, 45, 60, 90 seconds)
- Planned source labels for YouTube, TikTok, Instagram, Facebook, Twitch, Kick and direct video URLs

## Important
This is a user-interface update only. It does not yet download platform videos, run AI highlight detection, transcribe, caption, reframe, or render clips. Those features require a processing backend and permitted source integrations.

## Render
Root Directory: leave blank if these files are placed at the repository top level.
Build Command: `pip install -r requirements.txt`
Start Command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
