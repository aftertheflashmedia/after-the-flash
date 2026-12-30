# Boards setup

Private team area at `/boards` (not linked from the public site). All client data lives in Supabase, never in this repo.

## One-time steps

1. **Supabase project.** In the Supabase dashboard open **SQL Editor → New query**, paste `supabase/migrations/0001_boards.sql`, press **Run**. This creates the tables (row level security on, no public policies) and a private `inspo` storage bucket.
2. **Keys.** In Supabase go to **Project Settings → API**. Copy the project URL and the `service_role` key.
3. **Session secret.** Generate one in a terminal: `openssl rand -base64 32`.
4. **Vercel.** Project **Settings → Environment Variables**, add these for Production (and Preview if wanted), then redeploy:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY` (server only, never prefix with `NEXT_PUBLIC_`)
   - `BOARDS_PASSWORD` (type the team password yourself)
   - `BOARDS_SESSION_SECRET`
5. **Local.** Put the same four in `.env.local` (gitignored).
6. **Automatic updates.** Add `BOARDS_SYNC_TOKEN` (32+ random characters) to Vercel, and give the same value to the scheduled Claude task as a network secret for `aftertheflashmedia.vercel.app`: header `Authorization`, value `Bearer <token>`. See `docs/boards-sync.md`.
7. **First boards (manual alternative).** Sign in at `/boards`, press **Import boards**, paste the seed JSON. Importing twice is safe: existing boards are skipped, so edits are never overwritten.

## How it is protected

- One shared password, checked on the server with a constant-time compare. If the env var is missing, nobody gets in.
- Signed, httpOnly, sameSite cookie, 30 days. Every page and server action re-checks it.
- 5 wrong tries from one IP locks that IP for 15 minutes. Many wrong tries across all IPs only slow sign-in down, so a stranger can't lock the team out. IPs are stored hashed.
- The browser never gets the service key. Photos upload to a private bucket through one-time links and are shown with links that expire after an hour.
- `noindex` headers and metadata on every `/boards` route. Analytics scripts are not loaded there.

## Calendar reminders (optional)

A to-do's **Remind** date creates a 9:00 AM event in a shared Google Calendar. Moving the date moves the event; ticking or deleting the to-do removes it.

1. Run `supabase/migrations/0002_calendar.sql` in the SQL Editor.
2. Google Cloud console: create a project, enable **Google Calendar API**, then **IAM & Admin → Service Accounts → Create**. Open it, **Keys → Add key → JSON**.
3. In Google Calendar create a calendar (e.g. "Boards"). **Settings and sharing → Share with specific people**: add the service account email with **Make changes to events**. Also share it with the team.
4. Copy the **Calendar ID** from that same settings page.
5. Add to Vercel and `.env.local`: `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_SERVICE_ACCOUNT_KEY` (the `private_key` value from the JSON), `GOOGLE_CALENDAR_ID`. Redeploy.
6. Each team member: in Google Calendar, open that calendar's **Settings → Event notifications** and turn on notifications so the phone buzzes.
