# Deploying to Hostinger

The whole site is **one Node.js app**: website, admin panel (`/admin`) and API (`/api`) are one Next.js project. You need a Hostinger plan that runs Node.js apps from GitHub (Business web hosting or a Cloud plan) and a MySQL database on the same plan.

| What | URL |
|---|---|
| Website | https://kayaldentalcare.com |
| Admin panel | https://kayaldentalcare.com/admin |
| API | https://kayaldentalcare.com/api (check: `/api/health`) |

---

## 1. Create the MySQL database

hPanel → **Databases** → **MySQL Databases**: create a database and a user, and note the database name, user, password and host that hPanel shows. Your connection string is:

```
DATABASE_URL="mysql://<user>:<password>@<host>:3306/<database>"
```

URL-encode special characters in the password: `@` → `%40`, `#` → `%23`, `/` → `%2F`, `:` → `%3A`.

Create the tables: hPanel → **Databases** → **phpMyAdmin** → select the database → **Import** → choose `prisma/schema.sql` from this repo. (Or, from a computer that can reach the database, run `npm run db:push` with `DATABASE_URL` set.)

## 2. Create the app

1. hPanel → **Websites** → **Add website** → **Node.js Web App** → **Import Git repository** → choose `Kayak-Dental-Tourism`, branch `main`.
2. Build settings:
   - Framework: **Next.js**
   - Root directory: the repository root (leave empty)
   - Build command: `npm run build` (runs `prisma generate`, then `next build`)
   - Start command: `npm start`
   - Node.js version: 20 or newer
3. Environment variables (all names are in `.env.example`):
   - `DATABASE_URL`: the connection string from step 1
   - `JWT_SECRET`: a long random string, e.g. the output of `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
   - `ADMIN_EMAIL` and `ADMIN_PASSWORD` (or `ADMIN_PASSWORD_HASH`): the admin login
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`: the mailbox that sends all emails (for Gmail, `SMTP_PASS` is an App Password)
   - `CLINIC_EMAIL`: the inbox that gets a notice for every new booking and contact message
   - The `.env` file on your computer is **not** uploaded. After changing any of these, save and restart the app in hPanel.
   - Optional: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
   - `NEXT_PUBLIC_SITE_URL=https://kayaldentalcare.com`: one address only (not a comma-separated list). The website and API share this address, so no CORS or extra origins are needed.
4. Connect the domain `kayaldentalcare.com` (and `www.kayaldentalcare.com`) to the app and deploy.

On its first start against the empty database, the app creates the admin user from `ADMIN_EMAIL`/`ADMIN_PASSWORD` and imports the doctors, services, FAQs and testimonials from `data/*.json`.

## 3. Check everything

- https://kayaldentalcare.com/api/health shows `"status":"OK"` and `"database":"mysql"`. If it says `"json-files"`, the app could not reach MySQL; see Troubleshooting.
- The website shows doctors, services and FAQs.
- Book a test appointment. It appears in the admin panel, and the patient email arrives.
- Log in at https://kayaldentalcare.com/admin/login.
- SSL: hPanel issues certificates for connected domains. Check that the site opens with `https://`.

Optional, once: import the review videos into the database. On a computer with FFmpeg installed, set `DATABASE_URL` to the live database and run `npm run seed`.

---

## Updating the site later

Merge to `main` and push. Hostinger rebuilds and redeploys automatically.

If `prisma/schema.prisma` changed, update the live tables too: run `npm run db:push` against the live database, or apply the change in phpMyAdmin.

## Where files are stored

Uploaded photos, reports and videos are stored **in the MySQL database** (the `media` tables), so they survive redeploys. Only while the database is unreachable does the app fall back to the `uploads/` folder on disk, or to Cloudinary if configured. Keep `DATABASE_URL` working so nothing is stored on the app's disk.

## Troubleshooting

| Symptom | Fix |
|---|---|
| `/api/health` says `"database":"json-files"` | `DATABASE_URL` is wrong (user, password, host, database name or encoding), the user lacks privileges, or the tables weren't created (step 1). Fix it and redeploy or restart the app. |
| Admin login always says "Invalid email or password" | `ADMIN_EMAIL` / `ADMIN_PASSWORD` aren't set. Set them and restart; the app updates the admin password from the environment on start. |
| Admins are logged out after every restart | `JWT_SECRET` is missing or shorter than 16 characters. |
| No emails arrive | Open the admin dashboard: the email banner says what's wrong. Click **Send test email**. "Gmail rejected the login" means `SMTP_PASS` must be a Google App Password. "Could not connect" means the port is blocked: set `SMTP_PORT=465` and restart. If Gmail still fails, create a mailbox in hPanel → **Emails** and use its SMTP settings. |
| Build fails at `prisma generate` | Check that the Node.js version is 20 or newer and redeploy. |
