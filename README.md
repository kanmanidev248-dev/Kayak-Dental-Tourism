# Kayal Dental Tourism

One Next.js app (App Router, React, TypeScript) serves the public website, the admin panel at `/admin`, and the API at `/api`. Data is stored in MySQL/MariaDB through Prisma. When no database is reachable, the app uses the JSON files in `data/` instead.

```powershell
npm install
copy .env.example .env    # then fill it in (optional for a first look)
npm run dev               # http://localhost:3000
```

Without MySQL, `npm run dev` stores data in `data/*.json`. To log in to `/admin`, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env` (copy `.env.example`): there is no built-in default login.

| Command | What it does |
|---|---|
| `npm run dev` | Development server with hot reload |
| `npm run build` | `prisma generate` + production build |
| `npm start` | Serve the production build (uses `$PORT`, default 3000) |
| `npm run seed` | Copy `data/*.json` and videos into an empty database (safe to re-run) |
| `npm run db:push` | Create or update the database tables from `prisma/schema.prisma` |
| `npm run typecheck` / `npm run lint` | TypeScript check / oxlint |

## Project structure

```
app/
  (site)/              public pages: each page.tsx sets the title and renders a page component
  admin/               admin panel; AdminGate sends visitors without a session to /admin/login
  api/                 the API: one route.ts per endpoint (see below)
  uploads/[...path]/   files saved on disk while the database was offline
  layout.tsx           <html>, fonts, metadata, toasts
  not-found.tsx        404 page (keeps the site header and footer)
components/
  pages/               the page components (client components), admin/ for the admin panel
  Navbar/ Footer/ SiteShell/ AdminLayout/ AdminGate/ AppointmentModal/ icons/
lib/
  api.ts               browser API client (axios, calls /api)
  auth.ts, types.ts, phoneValidation.ts, videoStorage.ts, siteVideos.ts, apiError.ts
  server/              server-only code used by app/api
    db.ts              Prisma client; connects at start-up, falls back to JSON files
    store.ts           one storage API over MySQL or data/*.json
    content/           doctors, services, faqs, feedback, appointments: stores + validation
    auth.ts            admin login and JWT checks
    security.ts        rate limits, validation helpers
    http.ts, multipart.ts   JSON body limits, streamed file uploads
    media.ts, uploads.ts, serveUpload.ts, cloudinary.ts   file storage (DB chunks, disk, Cloudinary)
    email.ts           patient emails over SMTP
    seed.ts, importToDb.ts  first-start seeding and JSON → database import
prisma/                schema.prisma (+ schema.sql for phpMyAdmin)
data/                  JSON storage used when the database is offline, and the source for seeding
public/                images, icons
styles/                CSS
scripts/               seed.ts, upload-site-videos.js
instrumentation.ts     connects to the database when the server starts
```

## API

| Endpoint | Access |
|---|---|
| `POST /api/auth/login`, `GET /api/auth/me` | public (10 attempts per 15 min per IP) / admin |
| `GET /api/doctors`, `/api/doctors/:id`, `/api/services`, `/api/services/slug/:slug`, `/api/faqs`, `/api/feedback/published` (video reviews the clinic chose to show) | public |
| `POST /api/appointments`, `POST /api/appointments/upload`, `POST /api/feedback` | public (30 per hour per IP, shared) |
| `GET /api/appointments/booked-slots?date=&doctorName=` | public |
| `GET /api/{doctors,services,faqs}/admin/all`, `POST` / `PUT /:id` / `DELETE /:id` on each | admin |
| `GET /api/appointments`, `/api/appointments/stats`, `PUT`/`DELETE /api/appointments/:id`, `POST /api/appointments/:id/book-visit` | admin |
| `GET /api/feedback`, `PUT`/`DELETE /api/feedback/:id`, `POST /api/feedback` with `addedByAdmin: true` (feedback added in the admin panel, no emails) | admin |
| `GET /api/media/:id/:token` | files stored in the database (supports video seeking) |
| `GET /api/health` | status, and whether MySQL or the JSON files are in use |

Admin requests send `Authorization: Bearer <token>` from `/api/auth/login`.

Deployment: see [DEPLOY-HOSTINGER.md](DEPLOY-HOSTINGER.md).
