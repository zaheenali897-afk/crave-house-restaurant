#!/bin/sh
# Used by every host: bring the database up to date, then serve.
set -e
export DJANGO_SETTINGS_MODULE="${DJANGO_SETTINGS_MODULE:-config.settings.production}"
python manage.py migrate --noinput
exec gunicorn config.wsgi:application --config gunicorn.conf.py
