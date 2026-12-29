# Crave House

A fast-food restaurant shop: cinematic storefront, ordering, customer accounts and a dashboard that controls all of it.
React 19 + TypeScript + Vite in `frontend/`, Django + Django REST Framework in `backend/`.
In production Django serves both from one address.

```
backend/
  apps/core         site, delivery and restaurant settings, picture library, starter content
  apps/accounts     users, roles, addresses, password reset
  apps/catalog      categories, products, sizes, add-ons
  apps/promotions   coupons, promotions
  apps/cart         basket and every price calculation
  apps/orders       checkout, order workflow, payment gateways, emails
  apps/reviews      customer reviews and approval
  apps/content      homepage sections, links, banners
  apps/manage       the dashboard's API
  config/settings   base, development, production, test
  starter/          pictures used by load_starter, with CREDITS.txt
  tests/
frontend/src/
  home/ pages/ account/ components/ layout/    the shop
  admin/                                       the dashboard, loaded only by staff
deploy/             systemd and nginx files for a VPS
tools/              the Blender scripts that made the 3D food, the backdrop and the burger layers
Dockerfile  render.yaml  railway.json
```

## Run it locally

You need Python 3.12 or newer and Node 20.19 or newer.

Backend:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python manage.py migrate
python manage.py load_starter
python manage.py createsuperuser
python manage.py runserver
```

On Windows, activate with `.venv\Scripts\activate`.

Frontend, in a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open <http://localhost:5173>. The dashboard is at <http://localhost:5173/admin>.

SQLite, cash payment and emails printed in the backend's terminal work with no configuration.

- `load_starter` fills an empty shop with 28 sample dishes, pictures and homepage text. It stops if there is already content, and creates no orders, customers or reviews.
- To see the production arrangement locally, run `npm run build` in `frontend/` and open <http://localhost:8000>.

## The dashboard login

`python manage.py createsuperuser` asks for an email, a name and a password, and creates an **owner**. Nothing is preset. Sign in at `/admin`.

| Role | Can do |
| --- | --- |
| Owner | Everything, including settings and team |
| Manager | Everything except settings and team |
| Kitchen | Orders only |

To add staff, let them sign up on the site, then give them a role under Settings, Team.

## Configuration

Local: copy `backend/.env.example` to `backend/.env`. On a host, enter the same names in its environment settings. `.env` is never committed.

| Variable | In production |
| --- | --- |
| `DJANGO_SECRET_KEY` | Required. 40+ random characters |
| `DATABASE_URL` | Required. PostgreSQL connection string |
| `ALLOWED_HOSTS` | Your domains, comma separated. Render and Railway addresses are added automatically |
| `SITE_URL` | Public address, such as `https://example.com`. Used in emails, payment links and search engines |
| `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, `DEFAULT_FROM_EMAIL` | Needed for order emails and password resets |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Only for card payments |
| `MEDIA_ROOT` or `S3_*` | Where uploads live. Must survive a deploy |
| `TRUSTED_PROXY_COUNT` | `1` behind Render, Railway or nginx |

Make a secret key:

```bash
python -c "import secrets; print(secrets.token_urlsafe(60))"
```

Name, logo, contact details, hours, fees, tax, currency and minimum order are set in the dashboard, not here.

## Deploy

`backend/start.sh` is the start command everywhere: it migrates the database, then starts Gunicorn. The health check is `/healthz`.

### Render

1. Push this repository to GitHub. In Render choose **New, Blueprint** and pick it. `render.yaml` creates the web service, a PostgreSQL database and a disk for uploads. These are paid plans.
2. When the first deploy is live, open the service's **Shell** and run:

```bash
python manage.py load_starter
```

```bash
python manage.py createsuperuser
```

3. Restart the service once. This hands the files made in the shell to the web process.
4. For your own domain, add it in Render and set `ALLOWED_HOSTS` and `SITE_URL`.

### Railway

1. New project from the GitHub repository. `railway.json` selects the Dockerfile.
2. Add a PostgreSQL service, and a volume on the web service mounted at `/data`.
3. Set `DATABASE_URL` to `${{Postgres.DATABASE_URL}}`, plus `DJANGO_SECRET_KEY` and `TRUSTED_PROXY_COUNT=1`. Generate a domain under Networking and redeploy.
4. Connect with `railway ssh`, run the two commands above, then restart once.

### Vercel

One project serves the whole site. `backend/vercel.json` and `backend/build_vercel.sh` build the React app, put its files on Vercel's network and run Django as a function. Vercel stores no files, so it needs an outside PostgreSQL database and an S3-compatible bucket.

1. Import the repository. Set **Root Directory** to `backend` and leave **Include files outside the root directory** on.
2. Add these for Production: `DATABASE_URL`, `DJANGO_SECRET_KEY`, `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT_URL`, `S3_PUBLIC_DOMAIN`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` and `TRUSTED_PROXY_COUNT=1`. The build stops and names what is missing. Without the two keys the site runs, but the dashboard cannot add or delete pictures.
3. Deploy. Every production build also runs the database migrations.
4. Vercel has no shell. Set `LOAD_STARTER=1` for the first build to load the sample menu and pictures; it never changes a shop that has content. Without bucket keys, run `python manage.py load_starter --export pictures`, upload the `starter` folder it makes to the bucket by hand, and set `LOAD_STARTER=uploaded` instead. For `createsuperuser`, put the same database and bucket values in `backend/.env` on your computer and run it there.
5. After adding your own domain, set `SITE_URL` and redeploy.

Uploads are limited to 4 MB here, because Vercel refuses larger requests. `regions` in `vercel.json` is Singapore; choose the one nearest your database.

### VPS (Ubuntu)

Install Python 3.12+, Node 20.19+, PostgreSQL and nginx, and create a database. Then:

```bash
sudo useradd --system --create-home crave
```

```bash
sudo git clone <your repository> /srv/crave-house
```

```bash
cd /srv/crave-house/frontend && sudo npm ci && sudo npm run build
```

```bash
cd /srv/crave-house/backend && sudo python3 -m venv .venv && sudo .venv/bin/pip install -r requirements.txt
```

Create `backend/.env` from `.env.example`, fill in the required values and add `DJANGO_SETTINGS_MODULE=config.settings.production`. Then:

```bash
sudo .venv/bin/python manage.py collectstatic --noinput
```

```bash
sudo .venv/bin/python manage.py migrate
```

```bash
sudo .venv/bin/python manage.py load_starter
```

```bash
sudo .venv/bin/python manage.py createsuperuser
```

```bash
sudo chown -R crave:www-data /srv/crave-house && sudo chmod 640 .env
```

Copy `deploy/crave-house.service` to `/etc/systemd/system/` and `deploy/nginx.conf` to `/etc/nginx/sites-available/crave-house`, put your domain in the second, link it into `sites-enabled`, then:

```bash
sudo systemctl enable --now crave-house && sudo systemctl reload nginx
```

```bash
sudo certbot --nginx
```

### Frontend on its own host

Normally unnecessary. If you want it: build with `VITE_API_URL=https://api.example.com` and `VITE_BASE=/`, publish `frontend/dist` with every path falling back to `index.html`, and set `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS` and `COOKIE_SAMESITE=None` on Django. Per-page titles for link previews are written by Django, so they are lost in this arrangement.

## Card payments

1. Set `STRIPE_SECRET_KEY`.
2. In Stripe add a webhook to `https://your-domain/api/orders/webhooks/payment/` with the events `checkout.session.completed`, `checkout.session.async_payment_succeeded` and `checkout.session.expired`. Put its signing secret in `STRIPE_WEBHOOK_SECRET`.
3. Switch on card payment under Settings, Delivery and payment.

An order becomes paid only when Stripe confirms it to the backend. Without a key, checkout offers cash only. Another provider is one class in `backend/apps/orders/gateways.py`.

## Before you open

The dashboard's overview lists what is missing. Replace the sample menu, prices and pictures: the photographs are temporary (sources in `backend/starter/CREDITS.txt`). Every picture and text on the homepage is under **Homepage** in the dashboard.

## The look

Black, red and smoked glass. Every colour is a token in `frontend/src/styles/tokens.css`; the glass itself is `.glass` and `.glass-dark` in `base.css`.

The homepage opens with a burger under a glass dome, and the delivery section has a takeaway box that opens, whose burger rises out of it and is cut into an upper and a lower half. Both are drawn live in 3D with [Three.js](https://threejs.org) and follow the scrollbar, forwards and backwards. The food itself cannot be edited in the dashboard; every word, time and fee beside it can. To show your own burger at the top instead, open **Homepage > Opening scene**, switch off **Play the glass dome film** and upload the burger and its layers.

- The code is in `frontend/src/home/live`. `hero.ts` and `delivery.ts` say what moves when, `kitchen.ts` holds the materials, `live.ts` draws.
- Add `?speed` to the homepage address, as in `http://localhost:8000/?speed`, to see frames per second and drawing resolution on your machine.
- A device without 3D, or one set to reduced motion, shows the stills in `live/stills`.

To build the shapes and texture maps again (about an hour on four cores; Python 3.13, Node, and `ktx` from [KTX-Software](https://github.com/KhronosGroup/KTX-Software) on the PATH):

```bash
pip install bpy==5.2.6
python tools/bake.py out/baked
npm install --no-save @gltf-transform/core @gltf-transform/functions @gltf-transform/extensions meshoptimizer
node tools/simplify.mjs out/baked frontend/src/home/live/assets
python tools/render_backdrop.py backdrop.png --samples 32
```

The line drawing of the empty takeaway box, shown in an empty basket, uses the Hairline core (MIT, licence in `frontend/src/hairline/core`).

## Checks

```bash
cd backend && python manage.py test --settings=config.settings.test --parallel
```

```bash
cd frontend && npm run build
```
