# Backend (FastAPI)

## Run locally
```
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
cp .env.example .env
.venv/bin/alembic upgrade head      # create tables
.venv/bin/python -m app.seed        # optional sample events
.venv/bin/uvicorn app.main:app --reload
```
API docs: http://localhost:8000/docs

## Use Neon
Set `DATABASE_URL` in `.env` to your Neon connection string, then run `alembic upgrade head`.

## Tests
`.venv/bin/python -m pytest`
