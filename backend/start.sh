#!/bin/sh
# Used by every host: bring the database up to date, then serve.
set -e
if [ "$(id -u)" = 0 ] && id crave >/dev/null 2>&1; then
  mkdir -p "${MEDIA_ROOT:-/data/media}"
  chown -R crave "${MEDIA_ROOT:-/data/media}"
  exec setpriv --reuid crave --regid crave --init-groups env HOME=/home/crave sh "$0" "$@"
fi
export DJANGO_SETTINGS_MODULE="${DJANGO_SETTINGS_MODULE:-config.settings.production}"
python manage.py migrate --noinput
exec gunicorn config.wsgi:application --config gunicorn.conf.py
