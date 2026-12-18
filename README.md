# Wedding photo wall

Guests scan a table QR code, share up to five photos or short videos per table, and swipe through the gallery. No account or app install required.

## Set up Supabase

1. Create a [Supabase project](https://supabase.com/dashboard). In **SQL Editor**, run [`supabase/schema.sql`](supabase/schema.sql). It creates the tables, enables row-level security, and configures the public `shots` bucket with a 10 MB file limit. In **Storage Settings**, confirm the project's global upload limit is at least 10 MB.
2. Copy the environment example. Get the **Project URL** from the Supabase Connect dialog and the **publishable** and **secret** keys from **Project Settings → API Keys**.

   ```bash
   cp .env.example .env.local
   ```

   | Variable | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase `sb_publishable_…` key |
   | `SUPABASE_SECRET_KEY` | Supabase `sb_secret_…` key; server and local scripts only |
   | `BASE_URL` | Origin printed in QR codes; use `http://localhost:3000` for desktop development |

3. Use Node.js 22.18+ (24 LTS recommended). Install, seed the tables, and start Next.js:

   ```bash
   npm ci
   npm run seed -- 12
   npm run dev
   ```

   Seeding preserves any existing table keys. Edit [`config/wedding.ts`](config/wedding.ts) to change names, date, welcome text, and backdrop images. Put replacements in `public/` and update the static imports. Next.js gives each image a fingerprinted URL so browsers can reuse it until the file changes.

   Cover artwork: [*Lake with Swans* (1908), Umberto Boccioni](https://www.nga.gov/artworks/220999-lake-swans), National Gallery of Art, public domain.

## Test on a phone

For local testing on the same network, start Next.js bound to your Mac's LAN IP. A device cannot use your Mac's `localhost`.

```bash
MAC_IP=$(ipconfig getifaddr en0)
npm run dev -- --hostname "$MAC_IP"
```

In another terminal, run `BASE_URL="http://$(ipconfig getifaddr en0):3000" npm run qr`, then scan a PNG. Preview and retake without using a slot. Send a shot and check that it appears and the shared count drops. Open `/gallery` and swipe through the table's shots.

Run `npm run test:shot-input` to check request validation without Supabase. Against a test project and its running app, run `npm run test:reserve -- http://localhost:3000`. Use the LAN origin instead if you bound Next.js to the LAN IP. The script creates two isolated tables, checks that a file one byte over 10 MB uses no slot, that exactly five of ten concurrent reserves at 10 MB succeed, and that one table cannot confirm or release another table's shot. It cleans up afterward and doesn't upload files.

On a phone, open `/live`. Scroll across and down in portrait and landscape, use **+**, **−**, and **Fit**, and tap a partially covered photo to bring it forward. Pinching uses the browser's page zoom. Check that scrolling over a stack doesn't bring either photo forward.

For a projector, open `/live` and select **Fullscreen**. All visible shots stay on one Polaroid wall. Drag a card by its white border, or tab to it and use the arrow keys, to arrange the wall in that browser tab. New cards slide into empty space first, overlapping only when the wall is full. Videos loop muted while visible. Send a shot from another device to check that it appears without a refresh.

## Deploy to Vercel

1. Push the repo to your Git provider. In Vercel, choose **Add New → Project**, import the repo, and keep the **Next.js** preset. Use Node.js 24.x.
2. In the project's **Environment Variables**, set the three Supabase variables above for **Production**. Mark `SUPABASE_SECRET_KEY` as **Secret**. Never prefix it with `NEXT_PUBLIC_`. If you change a variable after deploying, redeploy to apply it.
3. Deploy and open the production HTTPS URL on a phone using cellular data. Check that the home page and `/gallery` open without a Vercel login. Use this stable URL for printed QR codes, not a preview deployment.
4. Set `BASE_URL` in local `.env.local` to the production origin, or override it when generating codes:

   ```bash
   BASE_URL=https://your-wedding.vercel.app npm run qr
   ```

   The script writes a QR PNG and a standalone printable HTML card for each table, such as `qr-codes/table-1.png` and `qr-codes/table-1.html`. Both use high-error-correction codes. Keep generated files private outside the event: each code contains its table's upload key.

## Print tabletop QR cards

- Preview the design without Supabase credentials: run `npm run qr -- --preview`, then open `qr-codes/preview.html`. The preview has a placeholder, not a scannable code.
- To print live cards, generate them using the production `BASE_URL` above. Open each `table-*.html` in a browser and print on **4 × 6-inch portrait** paper at **100% / actual size**. Turn off headers and footers and turn on background graphics for the full palette.
- Scan a full-size test print with a phone before printing the set. Check that it opens the production upload page for the table number printed on the card.

## Moderate and download shots

Set a row's `status` to `hidden` in **Supabase → Table Editor → shots** to remove it from the gallery on the next visit. Hidden shots still count toward the table's five slots. The bucket is public: hiding a shot does not revoke a direct file URL that someone already has. `noindex` discourages indexing; it is not access control.

```bash
npm run download                   # downloads/table-1/, downloads/table-2/, …
npm run download -- ~/wedding-photos
```

Only `visible` shots are downloaded. Existing files are skipped. Use a new output directory for a fresh export; exports are not synced and do not remove files later marked hidden. Keep custom export directories outside Git.

Photos are resized to JPEG in the browser before the size check. Photos and videos each have a 10 MB upload limit (10,000,000 bytes). Guests can record a video or choose one from their device. The browser checks for a 10-second limit, with a 0.5-second tolerance for recordings only. If a video is over 10 MB and at most 150 MB, supported browsers try to make a smaller copy at up to 720p before upload. The original is untouched. Keep the page open while the copy is prepared. If the browser can't compress it, try HD at 30 fps or use a smaller clip. Videos that already fit are uploaded unchanged; playback depends on the browser's codec support. Uploads go directly to Supabase Storage, not through Vercel.

## Stay within Supabase Free limits

- **Roll out the cap.** In a test project, set the `shots` bucket's file size limit to 10 MB in **Storage → shots → Edit bucket** and deploy the updated app. Test a supported file at the limit and one just over it; confirm rejected uploads leave the table's remaining count unchanged. Check playback of any existing files larger than 10 MB. Once verified, deploy the app and lower the live bucket's limit during a quiet period so in-flight uploads can finish. Lowering the limit does not delete existing files.
- **Check storage.** Run `npm run storage:usage` to list the current bytes in the `shots` bucket, including hidden and unlinked files, without modifying anything. It warns when this bucket alone uses 800 MB (80% of the 1 GB Free allowance). Check **Supabase → Organization → Usage** for overall storage and bandwidth; the command does not measure other buckets, projects, or egress. At 14 tables, 70 new uploads at the cap would use at most 700 MB.
- **Free space safely.** Before deleting anything, back up the files and verify the backup against the originals. `npm run download` covers visible shots only; back up hidden and unlinked objects separately if you plan to remove them. Hide any visible shot before removing its file so the wall won't show a broken link, then delete only the verified originals in the **Storage** dashboard. Hiding a shot alone doesn't free storage. No files are deleted by the storage report.
- **Watch bandwidth separately.** Repeated views and video plays use bandwidth without increasing storage. If usage rises quickly during testing, consider tap-to-play on `/live`.
