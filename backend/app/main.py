import logging

from fastapi import APIRouter, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.admin import events as admin_events
from app.api.auth import routes as auth_routes
from app.api.public import contact as contact_routes, events, share as share_routes, site as site_routes
from app.core.config import settings

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")

if settings.is_production:
    problems = settings.production_problems()
    if problems:
        raise RuntimeError("Unsafe production configuration:\n - " + "\n - ".join(problems))

app = FastAPI(
    title="Event Management API",
    version="1.0.0",
    # no interactive docs / schema in production
    docs_url=None if settings.is_production else "/docs",
    redoc_url=None,
    openapi_url=None if settings.is_production else "/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Content-Type"],
)

SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}


@app.middleware("http")
async def reject_foreign_origin(request: Request, call_next):
    """CSRF defence: browsers always send Origin on cross-site writes; refuse unknown ones."""
    origin = request.headers.get("origin")
    if request.method not in SAFE_METHODS and origin and origin not in settings.cors_origin_list:
        return JSONResponse({"detail": "Origin not allowed"}, status_code=403)
    return await call_next(request)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    if request.url.path.startswith(("/api/auth", "/api/admin")):
        response.headers["Cache-Control"] = "no-store"
    if settings.cookie_secure:
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return response


api = APIRouter(prefix="/api")
api.include_router(events.router)
api.include_router(site_routes.router)
api.include_router(contact_routes.router)
api.include_router(auth_routes.router)
api.include_router(admin_events.router)
app.include_router(api)
app.include_router(share_routes.router)


@app.get("/health", tags=["meta"])
def health():
    return {"status": "ok"}
