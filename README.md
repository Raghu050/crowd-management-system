# Kloudspot Crowd Management System

A responsive Single-Page Application (SPA) built for the **Kloudspot Frontend Software Engineer** technical assessment. Connects directly to the provided Kloudspot staging REST APIs and Socket.IO stream (`https://hiring-dev.internal.kloudspot.com`).

## Tech Stack

- **React 18** + **Vite**
- **Bootstrap 5** & **React Bootstrap**
- **React Router DOM**
- **Recharts** (Area charts, Donut chart, `LIVE` reference marker)
- **Socket.IO Client** (`live_occupancy` and `alert` real-time streams)
- **Lucide React**
- **React Context API** (`AuthContext`, `SiteContext`, `SocketContext`)
- **Language Toggle**: English (`En`) and Arabic (`ع`)

## Features

- **Authentication (`/login`)**: JWT authentication via `POST /api/auth/login`, password visibility toggle, inline error states, and protected routes with automatic 401 session handling.
- **Multi-Site & Timezone Analytics**: Fetches venues via `GET /api/sites` and computes UTC epoch-millisecond date windows aligned to each site's IANA timezone, with a direct calendar date selector (defaulting to Today).
- **Overview Dashboard (`/overview`)**:
  - **KPI Cards**: Live Occupancy (real-time Socket.IO updates + yesterday baseline comparison), Today's Footfall, and Avg Dwell Time (`XXmin YYsec`).
  - **Overall Occupancy Chart**: Hourly time-series area chart with a red `LIVE` indicator line.
  - **Demographics Charts**: Gender ratio donut (`Chart of Demographics`) and hourly Male vs Female trend area chart (`Demographics Analysis`).
- **Crowd Entries (`/entries`)**: Server-side paginated visitor entry/exit table (`Name`, `Sex`, `Entry`, `Exit`, `Dwell Time`) via `POST /api/analytics/entry-exit`, marking active visitors with `--`.
- **Real-Time Alerts Drawer**: Slide-over drawer triggered from the top navbar bell icon, streaming `alert` events (`entry`, `exit`, `zone-entry`, `zone-exit`) with severity badges (`high`, `medium`, `low`) and site scoping.

## Getting Started

```bash
npm install
npm run dev
```

### Environment Variables

Optional `.env` overrides (defaults to the provided Kloudspot staging server):

```env
VITE_API_BASE_URL=https://hiring-dev.internal.kloudspot.com
VITE_SOCKET_URL=https://hiring-dev.internal.kloudspot.com
```

### Production Build

```bash
npm run build
```

SPA routing rewrites are included for both **Netlify** (`public/_redirects`) and **Vercel** (`vercel.json`).
