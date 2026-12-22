# Deployment guide (Linux VPS + nginx + Neon)

Layout: frontend at `https://app.example.com` (static files), API at `https://api.example.com`.
Keep both on the **same parent domain** so the admin cookie works with `SameSite=Lax`.
Replace `example.com` everywhere. Config files are in `deploy/`.

## 0. Before you start (one-time, in the dashboards)
1. **Neon:** use the production branch (`main`); keep `dev` for development. Copy the *pooled* connection string.
2. **Google Cloud Console → OAuth client:** add `https://app.example.com` to *Authorized JavaScript origins*.
3. **Rotate every secret that was pasted into chat** (Neon password, Google client secret, Cloudinary API secret, Gmail app password), and create a fresh `SECRET_KEY`.
4. DNS: `A` records for `app` and `api` pointing at the server.

## 1. Server setup (Ubuntu)
```
sudo apt install -y nginx python3-venv certbot python3-certbot-nginx
sudo useradd -m -s /bin/bash jive && sudo mkdir -p /srv/jive && sudo chown jive: /srv/jive
```
Copy the project to `/srv/jive` (git clone or rsync, **without** `.env`, `.venv`, `node_modules`).

## 2. Backend
```
cd /srv/jive/backend
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
cp .env.production.example .env && chmod 600 .env && nano .env     # fill every value
.venv/bin/alembic upgrade head                                      # creates tables in Neon
sudo cp ../deploy/jive-api.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now jive-api
curl http://127.0.0.1:8010/health
```
In production the app **refuses to start** if the config is unsafe (weak secret, non-HTTPS cookie/origin,
SQLite, empty admin list) and prints what to fix: `journalctl -u jive-api -n 30`.
Interactive `/docs` is disabled in production.

## 3. Frontend (build, then copy `dist/`)
```
cd frontend
echo "VITE_API_URL=https://api.example.com"            >  .env.production
echo "VITE_GOOGLE_CLIENT_ID=<your client id>"          >> .env.production
echo "VITE_SITE_URL=https://app.example.com"           >> .env.production   # home-page link preview
npm ci && npm run build
rsync -a dist/ jive@server:/srv/jive/frontend/dist/
```

## 4. nginx + HTTPS
```
sudo cp deploy/nginx-api.conf      /etc/nginx/sites-available/api.example.com
sudo cp deploy/nginx-frontend.conf /etc/nginx/sites-available/app.example.com
sudo ln -s /etc/nginx/sites-available/{api,app}.example.com /etc/nginx/sites-enabled/
sudo certbot --nginx -d api.example.com -d app.example.com
sudo nginx -t && sudo systemctl reload nginx
```

## 5. Smoke test
- `https://app.example.com` shows events; a details page opens directly (reload works).
- `https://app.example.com/admin/login` → Google sign-in → dashboard (only `ADMIN_EMAILS` accounts get in).
- Create an event with an uploaded image, publish it, see it on the home page; delete it.
- `https://api.example.com/docs` returns 404 (disabled).
- **Link previews:** `curl -s https://app.example.com/events/<slug> | grep -E "og:(title|image|description)"` prints the event's
  title, image and description. Then paste the event link into a WhatsApp chat: it should show the poster, title and date.
  WhatsApp and Instagram keep a copy of each preview for a while, so a link that was shared *before* this was set up, or an
  event edited after it was shared, can keep showing the old preview. Test with a brand-new event, or run the link through
  Facebook's Sharing Debugger (developers.facebook.com/tools/debug) to refresh it.
  Needs `PUBLIC_SITE_URL` and `FRONTEND_INDEX` in the API's `.env` (the app refuses to start in production without them),
  and `sudo systemctl restart jive-api` after changing them.

## Updating
```
cd /srv/jive/backend && git pull && .venv/bin/pip install -r requirements.txt \
  && .venv/bin/alembic upgrade head && sudo systemctl restart jive-api
```
Then rebuild and copy the frontend as in step 3.

## Operations notes
- **Logs:** `journalctl -u jive-api -f` (failed and successful admin logins are logged with email and IP).
- **Backups:** Neon keeps point-in-time history (retention depends on your plan); check the setting in the Neon console.
- **Rate limits** (per IP, per worker process): login 10/min, uploads 20/min, public API 120/min.
- **Adding/removing an admin:** edit `ADMIN_EMAILS`, restart `jive-api`; removed admins lose access immediately.
- **Different domains** for app and API (not recommended): set `COOKIE_SAMESITE=none` (needs HTTPS); the API's Origin check still blocks other sites.
