# Loco Trial Tools

One web app with two tools behind a login: **Daily Loco Trails** (built) and **RadTx NMS** (next phase).
Next.js 14 on Vercel, a new Supabase project for the app, and a read-only link to the loco portal's Supabase for makes.

## What is built
- Login with admin-created usernames and passwords (admin / user roles), history of runs, admin screens for users, make-name aliases and the company that gets its own column.
- **Daily Loco Trails**: upload a ZIP or a folder. The layout is detected automatically:
  - **A**: date folders (e.g. `29.10.26`) > section > loco folders > files. Logic unchanged.
  - **B**: section > loco folders > files with several dates. Rows that run past midnight are split at 00:00:00, which turns B into A, then the A logic runs.
  - Zero-start rule (00:00:00 to 00:00:06): the loco + direction + date is removed in every section. Trips are counted per loco per date.
  - Output workbook: Loco Details, Loco Trip Details, Date Wise Summary, Not Found Locos. Skipped files are listed on screen with reasons.
- Verified on your samples: both structures give a workbook identical to your `Loco_trails.xlsx` for the first three sheets.
- **Unique locos** (Unique Locos page): a running list of every loco that has run, stored in the app's database. After a Daily Loco Trails run, one button adds that run's new locos. The firm of each loco is read from the loco portal every time, so Not Found locos move to their firm once the portal has a make. Download Excel gives the example layout (all locos, one block per firm, count tab). Admin can import an existing list once.
- **RadTx NMS**: upload the master (.xlsx) and the section folders (ZIP or folder). The master is never changed: the result is an updated copy to download (Sheet1 colored dates in order, Sheet2 for locos not in the master, Sheet3 rebuilt for MEDHA / other firms).
  - Sections come from the Station list (station code, or station id for the numeric ones). Stations missing from the list fall back to the folder alias in Admin > RadTx rules and are listed as a warning on screen.
  - The rules (90 %, more than 2 stations, more than 3 bad) are editable in Admin > RadTx rules.
  - Verified against a headless run of the original Python logic on your master and data: no differences in values, colors or merged cells.
  - **Master in a Google Sheet** (optional): the page reads the live sheet, shows a preview of what will change, makes hidden backup tabs, writes only the changed cells, and can undo the last run. Sheet3 is rebuilt every run, as in the original tool.
    Setup: create a Google service account, enable the Sheets and Drive APIs, share the master sheet with the account's email as an Editor, then set `GOOGLE_SERVICE_ACCOUNT_JSON` and `GOOGLE_MASTER_SHEET_ID` (see `.env.example`). Test on a COPY of the sheet first.
    Without these two variables the RadTx page works with an uploaded master file.

## Setup
Needs Node.js 20.6 or newer. The app runs on Next.js 15 with React 19.
1. **New Supabase project** > SQL Editor: run the files in `sql/` in order: `01_schema_daily_loco_trails.sql`, `02_schema_radtx_addon.sql`, `03_seed_stations.sql`, `04_unique_locos.sql`.
2. Copy `.env.example` to `.env.local` and fill it in:
   - the new project's URL, anon key and service-role key (Project Settings > API),
   - `PORTAL_DATABASE_URL`: the loco portal's pooler connection string (Connect > Transaction pooler) using the `tool_reader` role and its password.
3. `npm install`, then check the portal link: `npx tsx --env-file=.env.local scripts/test-portal.ts`
4. First admin: `npx tsx --env-file=.env.local scripts/create-admin.ts <username> <password>`
5. `npm run dev` and open http://localhost:3000

## Deploy on Vercel (direct, no GitHub)
1. `npm i -g vercel` then `vercel login`
2. In this folder run `vercel` and answer the prompts (new project, framework Next.js is detected).
3. In Vercel > Project > Settings > Environment Variables add the four variables from `.env.example` (Production). `.env.local` is not uploaded.
4. `vercel --prod`
`vercel.json` runs the functions in Sydney (`syd1`), next to the Supabase database. Alternatively push the folder to GitHub and import it in Vercel.
The run endpoint is set to a 60 second limit (`maxDuration` in `src/app/api/ltt/run/route.ts`); your samples take about 2 seconds.

## Notes
- Uploaded input files are deleted after each run; only the generated Excel is kept (Storage bucket `outputs`).
- If the portal is unreachable, the last saved copy of the makes is used and the result screen says so.
- Make names are merged through the alias table (Admin > Make names). Loco IDs with no make in the portal show as "Not Found".
- `scripts/test-ltt.ts` is the comparison test used during development (it reads the sample files from `/mnt/user-data/uploads`; edit the paths to reuse it).
- The `xlsx` package from npm (0.18.5) reads the uploaded `.xls` files. It is fine for files from your own team; do not open it to anonymous uploads.
