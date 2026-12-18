# Wedding photo wall

## Scope and workflow

- Build a minimal, mobile-first demo. Guests scan a table QR code, send media, and browse all visible shots without signing up or installing an app.
- Use latest stable Next.js App Router with TypeScript, Tailwind CSS, Supabase Postgres and Storage (`@supabase/supabase-js`), Swiper Cards, and `qrcode`. Target Vercel. Check current official docs before using each API. Ask before adding dependencies outside this stack.
- Use a white background, dark text, one CSS accent variable, and large tap targets. Allow brief, optional UI motion alongside swiping. Respect reduced motion; avoid loops and full-page transitions.
- No login, admin page, slideshow, theming, or custom camera/video recorder.
- Work in order and stop after each phase with test instructions: (1) setup, schema, seed; (2) table landing; (3) upload, limits, concurrency test; (4) gallery and swipe viewer; (5) QR, download, setup and deploy README.

## Routes

- `/`: couple names, date, welcome, cover, and link to gallery.
- `/t/[table]?k=<key>`: event info, table number, shots left, photo and video capture buttons, preview/retake, name, greeting, Send with progress and retry, and this table's visible shots. Show “See the other tables” at zero remaining and “Other guests can see what you send.” Show “Please scan the QR code on your table.” for a wrong or missing key.
- `/gallery`: one card stack per table with visible shot count.
- `/gallery/[table]`: full-screen swipe stack with name and greeting. Videos play inline, tap for sound, and pause when swiped away.
- All pages are noindex. Gallery data must not be statically cached. Every guest can see visible shots from every table. Never include table keys in gallery data or pages.

## Media and limits

- Use file inputs: Take photo uses `accept="image/*" capture="environment"`; Record video uses `accept="video/*" capture="environment"` and shows “10-second max.” Upload photo uses `accept="image/*"` without `capture` to pick an existing photo.
- Resize photos in the browser to at most 2,000 pixels on the long edge and encode as JPEG at about 0.82 quality. Check videos in the browser for a 10-second duration with 0.5 seconds of tolerance. In supported browsers, make a smaller local copy of oversized videos up to 150 MB; leave the original untouched. Limit uploads to 10 MB (10,000,000 bytes), checking prepared files before reserving a slot and enforcing the size on the server. Show friendly rejection messages.
- Optional guest name: 40 characters max. Optional greeting: 140 characters max.
- Five shared slots per table, not per phone. Enforce slots 1–5 and `unique(table_number, slot)` in Postgres. Preview and retake do not claim a slot; Send claims a temporary hold, and only successful confirmation uses a shot. Hidden shots still count toward the limit.

## Data and upload

- `tables`: integer `number` primary key and non-null text `secret_key`.
- `shots`: UUID `id`, `table_number` FK, `slot`, `storage_path`, `media_type` (`photo` or `video`), `guest_name`, `message`, `status` (`pending`, `visible`, or `hidden`), and `created_at` timestamptz.
- Enable RLS with no public policies. Access the database only on the server with `SUPABASE_SECRET_KEY`. Use a public-read `shots` bucket with a 10 MB file cap and image/video MIME restrictions. Dashboard moderation sets `status` to `hidden`; it does not revoke public object URLs.
- `POST /api/shots/reserve` takes `{table, key, mediaType, contentType, size}`, validates the key and metadata, deletes pending reservations older than 10 minutes and cleans up their objects, claims the lowest free slot with conflict retries, and returns a shot ID and signed upload URL.
- Upload bytes straight from the browser to Supabase Storage, never through Next.js. Release the pending slot on a failed upload. Use unique object paths so expired uploads cannot affect later reservations.
- `POST /api/shots/confirm` takes `{shotId, table, key, name, message}`, checks that the uploaded object exists, and makes the shot visible.
- Add a test script that races 10 reservations against one isolated table, checks exactly five succeed, then cleans up only its test data.

## Project files

- `config/wedding.ts`: placeholder names, date, welcome, and cover.
- `supabase/schema.sql`: schema and bucket setup.
- `scripts/seed.ts`: create N numbered tables with random keys without overwriting existing keys.
- `scripts/qr.ts`: generate one high-error-correction PNG per table in `qr-codes/`, named by table number, using `BASE_URL`.
- `scripts/download.ts`: download visible shots to one folder per table.
- `scripts/storage-usage.ts`: report current storage in the `shots` bucket without changing files.
- `.env.example`: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `BASE_URL`.
- Ignore `.env.local` and `qr-codes/`. Never commit secrets or generated table QR codes.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
