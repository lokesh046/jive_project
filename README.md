# JIVE Experiences — Event Management

- `backend/`  FastAPI + PostgreSQL (Neon). Public events API, Google-login admin API, image upload (Cloudinary).
- `frontend/` React + TypeScript + Vite. Public site (black & gold) and admin panel at `/admin`.

## Run (two terminals)
Backend (port 8000 is used by Docker on this machine, so 8010 is used here):
```
cd backend
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt   # first time
cp .env.example .env     # first time; fill in values
.venv/bin/alembic upgrade head
.venv/bin/uvicorn app.main:app --reload --port 8010
```
Frontend:
```
cd frontend
npm install              # first time
cp .env.example .env     # set VITE_API_URL=http://localhost:8010 and VITE_GOOGLE_CLIENT_ID
npm run dev              # http://localhost:5173
```

## Admin access
Set `ADMIN_EMAILS=you@gmail.com,other@gmail.com` in `backend/.env`, restart the API, open `/admin`.
In Google Cloud Console, the OAuth client must list `http://localhost:5173` (and your production domain) as an authorized JavaScript origin.

## Tests
`cd backend && .venv/bin/python -m pytest`

## Production
See `DEPLOYMENT.md` (nginx, systemd and env templates are in `deploy/` and `backend/.env.production.example`).
