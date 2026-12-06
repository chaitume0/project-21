# Deploy checklist

## 1. Supabase (new app project)
1. Authentication > turn OFF "Allow new users to sign up".
2. SQL Editor: run the files in `sql/` one at a time, in this order:
   - `01_schema_daily_loco_trails.sql`
   - `02_schema_radtx_addon.sql`
   - `03_seed_stations.sql`   (Table Editor > `stations` should show 127 rows)
   - `04_unique_locos.sql`   (the unique loco list)
3. Project Settings > API: copy the Project URL, the anon (publishable) key and the service_role (secret) key.
4. Project Settings > General: note the region. Set `regions` in `vercel.json` to the Vercel region nearest to it (it is set to `syd1` for ap-southeast-2 Sydney).

## 2. Your computer (Node.js 20.6 or newer)
5. `npm install`
6. Copy `.env.example` to `.env.local` and fill in the first four values (leave the Google lines empty):
   NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, PORTAL_DATABASE_URL
   PORTAL_DATABASE_URL = the loco portal's pooler string with user `tool_reader.<project-ref>` (URL-encode special characters in the password).
7. Test the portal link (must say "Connected. 7520 locos with a make"):
   `npx tsx --env-file=.env.local scripts/test-portal.ts`
8. Create the first admin:
   `npx tsx --env-file=.env.local scripts/create-admin.ts <username> <password>`
9. `npm run dev`, open http://localhost:3000, sign in, and run one Daily Loco Trails and one RadTx job with your sample files.
   Compare the downloaded Excel files with your expected results.

## 3. Vercel
10. `npm i -g vercel` then `vercel login`
11. In this folder: `vercel link` (accept the defaults)
12. Add the four variables for Production:
    vercel env add NEXT_PUBLIC_SUPABASE_URL production
    vercel env add NEXT_PUBLIC_SUPABASE_ANON_KEY production
    vercel env add SUPABASE_SERVICE_ROLE_KEY production
    vercel env add PORTAL_DATABASE_URL production
13. `vercel --prod`, open the printed address, sign in, and repeat one run of each tool.

## Notes
- Never commit `.env.local` and never share the keys or the connection string.
- Google Sheet link-up (RadTx) is switched off until `GOOGLE_SERVICE_ACCOUNT_JSON` and `GOOGLE_MASTER_SHEET_ID` are set. It has not been tested against a live sheet.
- Run `npm audit` before going live. The `xlsx` package has no fixed npm version; only logged-in team users can upload files.
- A free Supabase project can pause when idle. Check the current rules.
