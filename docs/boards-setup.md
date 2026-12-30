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
6. **First boards.** Sign in at `/boards`, press **Import boards**, paste the seed JSON. Importing twice is safe: existing boards are skipped, so edits are never overwritten.

## How it is protected

- One shared password, checked on the server with a constant-time compare. If the env var is missing, nobody gets in.
- Signed, httpOnly, sameSite cookie, 30 days. Every page and server action re-checks it.
- 5 wrong tries from one IP locks that IP for 15 minutes. Many wrong tries across all IPs only slow sign-in down, so a stranger can't lock the team out. IPs are stored hashed.
- The browser never gets the service key. Photos upload to a private bucket through one-time links and are shown with links that expire after an hour.
- `noindex` headers and metadata on every `/boards` route. Analytics scripts are not loaded there.
