# Project LOOP — Node/Express + PostgreSQL/Prisma + React (CRA)

AI Customer-Feedback Intelligence Platform, built per the Zidio Development
"Project LOOP" brief. Backend uses **PostgreSQL + Prisma**, matching the
brief's original data-modelling stack; frontend is **React via Create React
App**. Every requirement, milestone, and rubric line from the brief applies
identically — only the framework choices changed.

## What's inside

- **Multi-tenant workspaces** with three roles: `ADMIN`, `ANALYST`, `VIEWER`.
  Every query is scoped server-side by the authenticated user's `workspaceId` —
  a user from one company can never read another company's data, even by
  guessing an ID.
- **Feedback ingestion**: single-entry form, CSV bulk upload with an
  imported/failed summary, and simulated channel buttons (support ticket,
  app-store review, community post) standing in for a real integration.
- **Inbox**: server-side pagination, case-insensitive search, filters
  (channel, sentiment, theme, status, date range), inline status workflow
  (NEW → REVIEWED → ACTIONED).
- **Analytics dashboard**: sentiment breakdown (pie), volume over time (line),
  top themes (bar) — all driven by real Prisma aggregation/raw queries, with
  stat cards.
- **Four AI features**, powered by the Anthropic Claude API:
  1. **Auto-classification** — every item gets sentiment, a score, theme(s),
     and a feature area, returned as validated structured JSON.
  2. **Theme clustering & trends** — feedback is grouped into named themes;
     a trends view compares the current vs previous period and flags spikes.
  3. **Ask LOOP** — retrieval-grounded Q&A. The backend retrieves the most
     relevant feedback first (see "About retrieval" below), then asks Claude
     to answer using only that retrieved context, with citations.
  4. **Voice-of-Customer report** — stats (top themes, sentiment mix, sample
     quotes) are pre-computed in code, then Claude writes the narrative
     around those real numbers so it can't invent figures.

## About retrieval (Ask LOOP)

The brief mentions `pgvector` for embeddings. This implementation doesn't
assume the `pgvector` Postgres extension is available (many free-tier hosts
don't enable it), so it ships a small, dependency-free retrieval layer
(`backend/services/embeddingService.js`) instead: a hashed bag-of-words
vector per feedback item, stored as a plain `Float[]` column, ranked by
cosine similarity in application code. It's genuinely functional end-to-end
and needs no extra extension or paid service to demo. If your Postgres host
supports `pgvector`, you can swap `embed()` / `retrieveTopK()` for a real
vector column and an `ORDER BY embedding <-> query_vector` query — every
call site in `routes/insights.js` stays the same shape.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18 + Create React App (`react-scripts`) + Tailwind CSS + Recharts + React Router + Axios |
| Backend | Node.js + Express |
| Database | PostgreSQL |
| ORM | Prisma (typed schema, migrations, queries) |
| Auth | JWT (jsonwebtoken) + bcryptjs, custom RBAC middleware |
| AI | Anthropic Claude API (`@anthropic-ai/sdk`) |
| Validation | Zod on every API boundary |
| CSV parsing | csv-parse |

## Project structure

```
project-loop/
  backend/
    prisma/
      schema.prisma    Workspace, User, Theme, Feedback, FeedbackTheme, Report
    lib/prisma.js       shared PrismaClient singleton
    middleware/         auth.js — JWT verification + role guard
    routes/             auth, feedback, themes, insights, reports, workspace
    services/           aiService.js (Claude calls), embeddingService.js (retrieval)
    utils/              csvParser.js
    seed.js             demo data + one login per role
    server.js
  frontend/
    public/
      index.html
    src/
      pages/           Login, Signup, Dashboard, Inbox, Trends, Ask, Reports, Settings
      components/      Navbar, ProtectedRoute, StatCard, Badge
      context/         AuthContext.js
      api/client.js    Axios instance with JWT interceptor
      index.js         CRA entry point
      App.js           routes
```

## Local setup

### Prerequisites
- Node.js 18+
- A PostgreSQL database — a free [Neon](https://neon.tech) or
  [Supabase](https://supabase.com) project both work well, or a local
  `postgres` install
- An Anthropic API key

### 1. Backend

```bash
cd backend
npm install                     # also runs `prisma generate` via postinstall
cp .env.example .env
# edit .env: set DATABASE_URL, JWT_SECRET, ANTHROPIC_API_KEY
npx prisma migrate dev --name init   # creates tables in your Postgres database
npm run seed                    # wipes and re-seeds demo workspace + ~130 feedback items
npm run dev                     # http://localhost:5000
```

You can inspect the database visually at any time with `npm run prisma:studio`.

### 2. Frontend

Built with **Create React App** (`react-scripts`).

```bash
cd frontend
npm install
cp .env.example .env   # optional - REACT_APP_API_URL=http://localhost:5000/api
npm start                # http://localhost:3000
```

In development, `package.json` sets `"proxy": "http://localhost:5000"`, so
API calls to `/api/*` are automatically forwarded to the backend — you don't
strictly need the `.env` file locally. Set `REACT_APP_API_URL` explicitly
when you deploy the frontend separately from the backend (e.g. Vercel +
Render), since the CRA dev-server proxy only applies to `npm start`.

### Demo credentials (after running `npm run seed`)

Workspace: **Acme Demo Co** — password for all three: `Password123!`

| Role | Email |
|---|---|
| ADMIN | admin@acmedemo.com |
| ANALYST | analyst@acmedemo.com |
| VIEWER | viewer@acmedemo.com |

## Environment variables

**backend/.env**
```
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/loop?schema=public
JWT_SECRET=change_this_to_a_long_random_string
ANTHROPIC_API_KEY=sk-ant-xxxxx
ANTHROPIC_MODEL=claude-sonnet-4-6
PORT=5000
CLIENT_URL=http://localhost:3000
```

**frontend/.env** (optional in dev; required once deployed separately from the API)
```
REACT_APP_API_URL=http://localhost:5000/api
```

## Deployment

- **Backend**: Render / Railway (Node service) + a hosted Postgres (Neon /
  Supabase / Railway Postgres). Run `npx prisma migrate deploy` as part of
  your deploy step to apply migrations.
- **Frontend**: Vercel / Netlify. Run `npm run build` (produces a static
  `build/` folder) and set `REACT_APP_API_URL` to your deployed API's URL
  as an environment variable in the hosting dashboard before building.

## Security notes

- The Anthropic API key is only ever read server-side (`services/aiService.js`)
  — it is never sent to the browser.
- Every route that touches feedback, themes, reports, or members is behind
  `requireAuth` and filters Prisma queries by `req.user.workspaceId`, which
  is derived from the verified JWT, never from client-supplied input.
- Role checks (`requireRole('ADMIN', 'ANALYST')`) are enforced in Express
  middleware, not just hidden in the UI — a forbidden action returns `403`.
- Passwords are hashed with bcrypt; never stored or logged in plaintext.
- `prisma/schema.prisma` uses foreign keys with `onDelete: Cascade` where
  appropriate so deleting a workspace cleanly removes its data.

## What's simplified vs. the reference brief

To keep this a runnable, honest submission rather than a stub, a few things
are intentionally pragmatic:
- Retrieval for Ask LOOP uses an in-app cosine-similarity ranker over a
  `Float[]` column instead of the `pgvector` extension (see "About
  retrieval" above) — swap in `pgvector` if your host supports it.
- PDF export for reports uses the browser's print dialog (`window.print()`)
  rather than a server-side PDF renderer — swap in a library like
  `pdfkit` or `puppeteer` if a downloadable PDF file is required.
- CSV import runs classification for each row in parallel after the import
  responds, rather than a background job queue — fine at seed-data scale,
  but a real job queue (BullMQ, etc.) would be the production next step.
