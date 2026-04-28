# Proveli App Boilerplate

A fully-wired Next.js 14 starter for Proveli platform apps. Auth, admin, error tracking, database, and the full Proveli design system are pre-built — start directly at feature work.

---

## What's included

- **Auth** — Clerk (email + password, social login ready)
- **Navigation** — Sidenav layout with mobile drawer, ProveliBar
- **Admin panel** — `/admin` protected by email allowlist, error log viewer
- **Database** — Prisma + PostgreSQL with `User`, `ErrorLog`, and `AuditLog` models
- **Error tracking** — Client error boundary + global handler, both POST to `/api/errors`
- **Rate limiting** — In-memory fallback locally, Vercel KV in production
- **Design system** — Proveli tokens, DM Sans + Playfair Display + JetBrains Mono fonts, shadcn/ui components
- **Type safety** — TypeScript strict mode, Zod at every API boundary

---

## Prerequisites

| Tool | Version | Install |
|------|---------|---------|
| Node.js | 18+ | [nodejs.org](https://nodejs.org) |
| pnpm | latest | `npm install -g pnpm` |

---

## 1. Clone with a fresh git history

Use `degit` to download the boilerplate without carrying over its commit history:

```bash
npx degit proveli/app-boilerplate my-app-name
cd my-app-name
git init
git add .
git commit -m "Initial commit"
```

> **Why `degit`?** A plain `git clone` copies the entire boilerplate git history into your new repo. `degit` gives you a clean slate — your first commit is your own.

If you'd prefer to clone normally and then reset:

```bash
git clone <repo-url> my-app-name
cd my-app-name
rm -rf .git
git init
git add .
git commit -m "Initial commit"
```

---

## 2. Install dependencies

```bash
pnpm install
```

---

## 3. Set up environment variables

Copy the example file and fill in your values:

```bash
cp .env.example .env.local
```

Then open `.env.local` and fill in the required fields:

```bash
# App identity — rename these for your app
NEXT_PUBLIC_APP_NAME=my-app-name
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Clerk — get these from clerk.com (see step 4)
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...

# Admin access — comma-separated emails that can access /admin
ADMIN_EMAILS=you@yourcompany.com

# Database — update if your Postgres credentials differ
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/my_app_name
```

Everything else (Sentry, Vercel KV, Blob, etc.) is optional locally — the app runs without them.

> **Note:** Prisma CLI reads `.env`, not `.env.local`. Make sure `DATABASE_URL` is in both files — same value.

---

## 4. Set up Clerk

1. Create a free account at [clerk.com](https://clerk.com)
2. Create a new application — choose **Email + Password** (and any social providers you want)
3. Go to **API Keys** and copy:
   - `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`
   - `CLERK_SECRET_KEY`
4. Paste both into `.env.local`

That's all you need locally. Webhooks (`CLERK_WEBHOOK_SECRET`) are only needed in production to sync users to your database.

---

## 5. Set up the database

1. Go to [neon.tech](https://neon.tech) and create a free account
2. Create a new project — pick any name and the region closest to you
3. On the project dashboard, copy the **Connection string** (it starts with `postgresql://`)
4. Paste it as `DATABASE_URL` in both `.env.local` and `.env`

```bash
# .env.local  (used by Next.js)
DATABASE_URL=postgresql://user:pass@ep-xxx.region.aws.neon.tech/neondb?sslmode=require

# .env  (used by Prisma CLI — create this file if it doesn't exist)
DATABASE_URL=postgresql://user:pass@ep-xxx.region.aws.neon.tech/neondb?sslmode=require
```

Then run migrations to create the tables:

```bash
pnpm db:migrate
```

---

## 6. Run the app

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000). You'll be redirected to `/sign-in`. Sign up, then you'll land on the dashboard.

---

## 7. Access the admin panel

The `/admin` route is protected by the `ADMIN_EMAILS` list in your `.env.local`. Sign in with an email that's on that list and go to [http://localhost:3000/admin](http://localhost:3000/admin).

---

## Customizing for your app

### Rename the app

Update these in `.env.local`:

```bash
NEXT_PUBLIC_APP_NAME=your-app-name
NEXT_PUBLIC_APP_URL=https://your-app.proveli-app.com
```

### Change the department color

The `NEXT_PUBLIC_DEPT` value controls the accent color across the entire app:

```bash
NEXT_PUBLIC_DEPT=ops       # cyan
NEXT_PUBLIC_DEPT=sales     # green
NEXT_PUBLIC_DEPT=finance   # amber
NEXT_PUBLIC_DEPT=people    # violet
NEXT_PUBLIC_DEPT=it        # blue
NEXT_PUBLIC_DEPT=shared    # proveli blue (default)
```

### Switch navigation layout

```bash
NEXT_PUBLIC_NAV_LAYOUT=topnav    # ProveliBar + full-width content
NEXT_PUBLIC_NAV_LAYOUT=sidenav   # ProveliBar + persistent left sidebar (default)
```

### Update the sidebar nav items

Edit [src/components/layouts/sidebar.tsx](src/components/layouts/sidebar.tsx) — the `DEFAULT_GROUPS` array controls the nav links.

---

## Available scripts

```bash
pnpm dev          # start dev server
pnpm build        # production build
pnpm typecheck    # run tsc --noEmit
pnpm lint         # run ESLint
pnpm db:migrate   # run Prisma migrations (dev)
pnpm db:deploy    # run Prisma migrations (production)
pnpm db:studio    # open Prisma Studio
pnpm db:generate  # regenerate Prisma client
```

---

## Tech stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 14 (App Router) |
| Language | TypeScript (strict) |
| Styling | Tailwind CSS + shadcn/ui |
| Auth | Clerk |
| Database | PostgreSQL + Prisma |
| Server state | TanStack Query |
| Client state | Zustand |
| Forms | React Hook Form + Zod |
| Animations | Framer Motion |
| Email | Resend + React Email |
| Error tracking | Sentry + built-in ErrorLog table |
| Icons | Lucide React |
| Package manager | pnpm |

---

## Deployment

This app deploys to Vercel out of the box.

1. Push your repo to GitHub
2. Import it at [vercel.com/new](https://vercel.com/new)
3. Add all environment variables from `.env.example` in the Vercel dashboard
4. Use your Neon `DATABASE_URL` — the same one from development works for staging, or create a separate Neon branch for production
5. Run `pnpm db:deploy` after your first deployment to apply migrations

For production, add Prisma Accelerate connection pooling by uncommenting the `DATABASE_URL` Accelerate line in `.env.example`.
