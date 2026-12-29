#!/bin/sh
# Vercel's build step: build the React app into backend/web, then bring the live database up to date.
# Vercel itself installs requirements.txt before this and runs collectstatic after it.
set -e
(cd ../frontend && npm ci && npm run build)
rm -rf web
cp -r ../frontend/dist web
if [ "$VERCEL_ENV" = production ]; then
  # Stops here, naming what is missing, rather than replacing a working site with a broken one.
  export DJANGO_SETTINGS_MODULE=config.settings.production
  python manage.py migrate --noinput
  # Vercel has no shell, so the first build can fill the empty shop and its bucket.
  case "$LOAD_STARTER" in
    1) python manage.py load_starter --if-empty ;;
    uploaded) python manage.py load_starter --if-empty --uploaded ;;
  esac
fi
