# 1. Build the React app
FROM node:22-slim AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# 2. Django serves the API and the built app from one address
FROM python:3.13-slim
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 DJANGO_SETTINGS_MODULE=config.settings.production FRONTEND_DIST=/app/web
WORKDIR /app/backend
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ ./
COPY --from=web /web/dist /app/web
# Collecting files needs settings to load, not real values. These exist only during this step.
RUN DJANGO_SECRET_KEY=used-only-while-building-the-image-never-at-runtime DATABASE_URL=sqlite:////tmp/build.sqlite3 ALLOWED_HOSTS=localhost \
    python manage.py collectstatic --noinput
RUN useradd --create-home crave && mkdir -p /data/media && chown -R crave /data /app/backend
ENV MEDIA_ROOT=/data/media
# Starts as root only to take ownership of a freshly mounted disk; start.sh then drops to the crave user.
EXPOSE 8000
CMD ["sh", "start.sh"]
