# CopyIt

A modern document publishing, clipboard sharing, and dual-storage file sharing web application built with React, TypeScript, Vite, Tailwind CSS v4, and Supabase.

Administrators can author or upload rich documents, publish one active document to the homepage, manage **Private Storage**, publish downloadable **Public Files**, transfer files cleanly between Private and Public buckets, and generate clean CopyIt-branded sharing links (`/f/:fileId`). Public visitors can read the published document, copy formatted content with one click, browse/search/preview supported public files, and download shared files without signing in.

## Features

- **Published Documents (`/`)** — Upload (`PDF`, `DOCX`, `ODT`, `TXT`, `MD`) or author rich documents with TipTap, preview formatting before publishing, and publish one live document at a time with real-time updates via Supabase Realtime and one-click HTML + plain-text **Copy All**.
- **Public File Sharing (`/files`)** — Unauthenticated visitors can browse, search, preview supported safe formats (common raster images, canvas-rendered PDFs via `pdfjs-dist`, and escaped plain text), download with original filenames, and copy branded sharing URLs.
- **Branded File Sharing Links (`/f/:fileId`)** — Dedicated public download page on CopyIt's own domain backed exclusively by `public_files` metadata, returning a clean unavailable state when a file is deleted or moved back to Private Storage.
- **Dual Storage Management (`/admin-panel/private-files`)** — Switch between **Private Files** (authenticated admin vault with drag-and-drop and clipboard paste-to-upload) and **Public Files** (admin-managed public downloads with confirmation before publishing).
- **Bidirectional Public / Private Transfers** — Move files cleanly between Private and Public Storage with collision-safe paths, database/storage consistency checks, and batch **Delete All** with partial-failure recovery.
- **PWA Support** — Installable web app (`vite-plugin-pwa`) with offline static shell caching while strictly excluding admin routes, Supabase auth tokens, database queries, and storage payloads from service-worker runtime caching.
- **Mobile-Responsive & Theme-Aware UI** — macOS-inspired green/sage interface with Light, System, and Dark modes, portal-positioned Radix dropdown menus, safe-area support (`viewport-fit=cover`), and responsive layouts down to 320px viewports.

## Tech Stack

- **Frontend:** React 19, TypeScript, React Router DOM, Vite, Tailwind CSS v4
- **UI Primitives & Icons:** Radix UI (`@radix-ui/react-dropdown-menu`), Lucide React
- **Editor & Sanitization:** TipTap v3, DOMPurify
- **Document & File Processing:** `mammoth` (DOCX), `pdfjs-dist` (PDF extraction & preview), `jszip` (ODT), `marked` (Markdown)
- **Backend:** Supabase (Authentication, PostgreSQL with RLS, Storage buckets, Realtime)
- **PWA & Hosting:** `vite-plugin-pwa`, Vercel (`vercel.json` SPA rewrites & service worker headers)

## Prerequisites

- Node.js 18+
- A [Supabase](https://supabase.com) project

## Local Setup

### 1. Clone & Install

```bash
git clone https://github.com/Apex79/CopyIt.git
cd CopyIt
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and set your Supabase Project URL and public anon key:

```bash
cp .env.example .env
```

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key-here
```

> Never place `SUPABASE_SERVICE_ROLE_KEY` or database passwords in frontend code or `.env` variables prefixed with `VITE_`.

### 3. Run Database & Storage Migrations

Execute the three SQL scripts in your Supabase Dashboard **SQL Editor** in order:

1. **`supabase-setup.sql`** — Creates the `public.documents` table, indexes, RLS policies, single-published-document trigger, Realtime publication, and `documents` storage policies.
   - Create a **private** Storage bucket named `documents` in Supabase Dashboard → Storage if it does not already exist.
2. **`private-files-migration.sql`** — Creates the `public.private_files` table, authenticated-only RLS policies, and the **private** `private-files` storage bucket (`anon` has zero access).
3. **`public-files-migration.sql`** — Creates the non-exposed `private_auth` schema (`private_auth.administrators`, `private_auth.is_admin()`), `public.public_files` table with least-privilege column grants for `anon`, admin-only write/delete RLS policies, and the `public-files` storage bucket (`50 MB` limit).

### 4. Configure the Administrator Account

1. In Supabase Dashboard → **Authentication** → **Users**, create your administrator user with email and password.
2. Copy the new user's UUID and authorize them as an administrator in the **SQL Editor**:

```sql
INSERT INTO private_auth.administrators (user_id, email)
SELECT id, email
FROM auth.users
WHERE id = '<YOUR_ADMIN_USER_UUID>'
ON CONFLICT (user_id) DO NOTHING;
```

*(Alternatively, assign `app_metadata.role = 'admin'` to that user in Supabase Auth.)*

### 5. Run Locally

```bash
npm run dev
```

Available scripts:

- `npm run dev` — Start Vite development server
- `npm run lint` — Run `oxlint`
- `npm run build` — Run TypeScript type check (`tsc -b`) and build `dist/`
- `npm run preview` — Preview the production build locally

## Deployment (Vercel)

1. Push the repository to GitHub or import it in Vercel.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Vercel Project Settings → Environment Variables.
3. Deploy. [vercel.json](vercel.json) configures SPA rewrites for routes such as `/files`, `/f/:fileId`, and `/admin-panel/*`, along with `Cache-Control` headers for `/sw.js` and `/manifest.webmanifest`.

## Security Notes

- Only `VITE_SUPABASE_URL` and the public `VITE_SUPABASE_ANON_KEY` are bundled into the frontend client.
- Public visitors have read-only access to published `documents` and `public_files` metadata; `private_files` and the `private-files` bucket are inaccessible to `anon`.
- Administrator write/move/delete mutations on `public_files` and storage buckets are enforced server-side via `private_auth.is_admin()` and Supabase RLS policies.
- Uploaded active web formats (e.g., HTML, SVG, scripts) are never rendered inline by the preview modal.
