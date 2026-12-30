# ClipGenius AI — Stage 2

This release adds a real video upload endpoint and a basic job-status endpoint.

## What works
- Upload MP4, MOV, M4V, WEBM and MKV videos.
- Choose 3, 5, 10 or 20 requested clips.
- Choose 15, 30, 45, 60 or 90 seconds.
- Server validates the file and stores it temporarily.
- API returns a job ID and upload status.

## Not included yet
AI highlight detection, transcription, animated captions, face tracking, vertical rendering, URL imports and downloadable generated clips are not implemented yet.

## Render settings
Keep the existing Root Directory:
`ClipGenius_AI_website/clipgenius-ai`

Build Command:
`pip install -r requirements.txt`

Start Command:
`uvicorn app.main:app --host 0.0.0.0 --port $PORT`

The app uses `/tmp/clipgenius_uploads` for temporary uploads. Render's local filesystem is ephemeral; uploaded videos can be lost when the service restarts or redeploys. This is a prototype upload milestone, not permanent storage. Large uploads may be limited by the hosting plan/proxy.

## Test
Open `/api/health` and confirm the response reports `"status": "ok"`.


## 10 GB upload configuration — important limitation
The application-level maximum defaults to 10,240 MB and can be changed with
the `MAX_UPLOAD_MB` environment variable. This is only an application setting.
It does NOT guarantee that Render's proxy, request handling, temporary disk,
memory, or timeout limits will permit a single 10 GB request.

The current prototype receives the whole upload through FastAPI and stores it
in ephemeral `/tmp` storage. For a reliable production 10 GB experience, replace
this upload path with resumable/multipart direct uploads to durable object
storage (for example, an S3-compatible bucket), then submit the stored object
for processing. Do not advertise guaranteed 10 GB uploads until that storage
and hosting path has been configured and tested.
