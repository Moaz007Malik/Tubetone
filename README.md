# YTMP (Tubetone)

**Local Windows media toolkit — download and convert on your PC, with a license API, marketing site, and admin console.**

<p align="center">
  <img src="music-logo.png" alt="YTMP logo" width="120" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Windows-Desktop-00ffc6?style=for-the-badge&logo=windows&logoColor=00ffc6&labelColor=0d1117" alt="Windows" />
  <img src="https://img.shields.io/badge/Python-yt--dlp%20%2B%20ffmpeg-00ffc6?style=for-the-badge&logo=python&logoColor=00ffc6&labelColor=0d1117" alt="Python yt-dlp ffmpeg" />
  <img src="https://img.shields.io/badge/Next.js-15-00ffc6?style=for-the-badge&logo=nextdotjs&logoColor=00ffc6&labelColor=0d1117" alt="Next.js 15" />
  <img src="https://img.shields.io/badge/Prisma-ORM-00ffc6?style=for-the-badge&logo=prisma&logoColor=00ffc6&labelColor=0d1117" alt="Prisma" />
</p>

## Overview

The product name in the app and website is **YTMP**; this GitHub repository is named **Tubetone**. It is a monorepo for a subscription Windows app plus the online pieces that issue licenses.

Downloads and conversion run on the user's PC with [yt-dlp](https://github.com/yt-dlp/yt-dlp) and ffmpeg. An online license is required to activate the desktop app. Only use this with media you have the right to download and keep.

A longer production checklist lives in [PRODUCTION.md](./PRODUCTION.md).

## Features

**Windows app (`launcher/`)**

- Download tab: paste links (one per line), Music (MP3) or Video (MP4), quality and bitrate controls, and optional full-playlist downloads
- Sources exercised in the UI include YouTube and Spotify (Spotify metadata is resolved, then matched for audio download); other http(s) links are handed to yt-dlp (the UI mentions SoundCloud, Vimeo, X, and similar)
- Convert tab: convert a local file or a whole folder to mp3, m4a, wav, flac, or opus — processing stays on the PC
- Library tab: search and open downloaded files; export an M3U playlist
- License activation, online heartbeat, and a yt-dlp updater
- Glass-style Tk UI; settings under `%LOCALAPPDATA%\YTMP`

**License API (`api/`)**

- Next.js routes under `/v1` for account lookup, license activate/heartbeat, app latest/download, and admin login
- Prisma models for users, subscriptions, licenses, devices, coupons, orders, admins, audit logs, and app config
- Optional mail via SMTP and/or Resend

**Website (`website/`)**

- Marketing pages: home, features, pricing, download, docs, FAQ, changelog, tools, support, account, activate, status, and legal

**Admin (`admin/`)**

- Login and console pages for dashboard, users, licenses, orders, coupons, audit, and settings

**Optional legacy path**

- Chrome extension (`extension/`) and a Python download server (`server/`) for an older remote/local download flow (also packaged in the root `Dockerfile` / `render.yaml`)

## Tech stack

| Area | Technology |
|------|------------|
| Desktop | Python, Tk / custom glass UI, yt-dlp, ffmpeg, PyInstaller, Inno Setup |
| API / site / admin | Next.js 15, React 19, TypeScript, Tailwind CSS 4 |
| API data | Prisma, JWT (`jose`), bcryptjs, Zod |
| Mail | Nodemailer (SMTP), optional Resend |

## Project structure

```
├── launcher/          # Windows app + installer build
├── api/               # License & order API (Next.js + Prisma)
├── website/           # Public marketing site (port 3000)
├── admin/             # Admin dashboard (port 3001)
├── extension/         # Optional Chrome extension
├── server/            # Optional legacy Python download server
├── PRODUCTION.md
├── Dockerfile         # Legacy download service, not the license API
└── render.yaml
```

## Getting started

Each Next.js app has its own `package.json`. From the repo root you can use the workspace scripts, or work in each folder.

**API** (default [http://127.0.0.1:8787](http://127.0.0.1:8787)):

```bash
cd api
# create .env and set the variables listed below (no example file is committed)
npm install
npm run db:setup    # prisma db push && seed
npm run dev
```

Useful scripts: `npm run db:push`, `npm run db:seed`, `npm run db:migrate`, `npm run build`, `npm start`.

**Website** ([http://127.0.0.1:3000](http://127.0.0.1:3000)):

```bash
cd website
# create .env.local with NEXT_PUBLIC_* variables
npm install
npm run dev
```

**Admin** ([http://127.0.0.1:3001](http://127.0.0.1:3001)):

```bash
cd admin
# create .env.local with NEXT_PUBLIC_API_URL
npm install
npm run dev
```

From the repo root: `npm run dev:api`, `npm run dev:website`, `npm run dev:admin`, and matching `build:*` / `start:*` / `build:all` scripts.

**Windows installer** (on a Windows dev machine):

```bat
cd launcher
REM Copy launcher\config.defaults.example.json → config.defaults.json and set API/site URLs
build.bat
build_installer.bat
```

Build Python deps are in `launcher/requirements-build.txt`. Desktop overrides can go in `%LOCALAPPDATA%\YTMP\config.json` (see `launcher/config.example.json` for the `apiUrl` and `websiteUrl` keys).

**Optional extension + server:** install ffmpeg, run `start-server.sh` / `start-server.bat` or `python server/server.py`, then load `extension/` unpacked in Chrome. Server deps are in `server/requirements.txt`.

Typical license flow in this codebase: a user places an order from the site pricing page, an admin marks it paid and issues a key, and the user activates that key in the Windows app.

## Environment variables

There are no `.env.example` files in this clone. Set these in each app's env file or host config. Names only — never commit values.

**API (`api/.env`)**

| Name | Used for |
|------|----------|
| `DATABASE_URL` | Prisma database connection |
| `JWT_SECRET` | Signing admin / license tokens |
| `ADMIN_EMAIL` | Admin login identity |
| `ADMIN_PASSWORD` | Admin login credential |
| `DOWNLOAD_URL` | Installer URL returned by the API |
| `APP_VERSION` | App version advertised by the API |
| `PUBLIC_WEBSITE_URL` | Public site URL |
| `SUPPORT_EMAIL` | Support contact used in mail |
| `CORS_ORIGINS` | Allowed browser origins |
| `LICENSE_TOKEN_TTL_HOURS` | License token lifetime |
| `OFFLINE_GRACE_HOURS` | Offline grace period after last heartbeat |
| `COOKIE_SECURE` | Secure cookie flag |
| `ADMIN_COOKIE_SAMESITE` | Admin cookie SameSite policy |
| `SMTP_HOST` | SMTP host (optional mail) |
| `SMTP_PORT` | SMTP port |
| `SMTP_SECURE` | SMTP TLS flag |
| `SMTP_USER` | SMTP username |
| `SMTP_PASS` | SMTP password |
| `SMTP_FROM` | SMTP from address |
| `RESEND_API_KEY` | Optional Resend mail |
| `RESEND_FROM` | Resend from address |

**Website (`website/.env.local`)**

| Name | Used for |
|------|----------|
| `NEXT_PUBLIC_API_URL` | License API base URL |
| `NEXT_PUBLIC_DOWNLOAD_URL` | Public installer link |
| `NEXT_PUBLIC_SUPPORT_EMAIL` | Support email shown on the site |

**Admin (`admin/.env.local`)**

| Name | Used for |
|------|----------|
| `NEXT_PUBLIC_API_URL` | License API base URL |

## Author

**Moaz Munawar**

- Portfolio: [moazmalik.com](https://moazmalik.com)
- GitHub: [@Moaz007Malik](https://github.com/Moaz007Malik)
- LinkedIn: [linkedin.com/in/moaz-munawar](https://www.linkedin.com/in/moaz-munawar/)
