# ClipGenius AI

A starter web app for uploading long videos as the first step in a short-form clipping workflow.

## Run locally
1. Install Python 3.10 or newer.
2. Create and activate a virtual environment.
3. Run `pip install -r requirements.txt`.
4. Run `uvicorn app.main:app --reload`.
5. Open http://127.0.0.1:8000.

## Deploy
This repository includes `render.yaml` for a basic Render deployment. Push the files to GitHub, then create a new Blueprint on Render and connect the repository.

## Current scope
This is an MVP starter, not a finished AI clipping service. It provides a landing page, video upload endpoint, and health check. Automatic transcript-based highlight detection, face tracking, caption generation, clip rendering, user accounts, billing, and production storage are not implemented.
