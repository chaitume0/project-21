import { JWT } from "google-auth-library";
import { HttpError } from "../auth";

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function creds(): { client_email: string; private_key: string } {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new HttpError(503, "Google Sheets is not set up yet (GOOGLE_SERVICE_ACCOUNT_JSON is missing).");
  const text = raw.trim().startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
  const j = JSON.parse(text);
  return { client_email: j.client_email, private_key: String(j.private_key).replace(/\\n/g, "\n") };
}

export const googleConfigured = () => !!process.env.GOOGLE_SERVICE_ACCOUNT_JSON && !!process.env.GOOGLE_MASTER_SHEET_ID;
export const masterSheetId = () => {
  const id = process.env.GOOGLE_MASTER_SHEET_ID;
  if (!id) throw new HttpError(503, "The master Google Sheet is not set up yet (GOOGLE_MASTER_SHEET_ID is missing).");
  return id.includes("/d/") ? id.split("/d/")[1].split("/")[0] : id;
};
export const serviceEmail = () => creds().client_email;

let jwt: JWT | null = null;
async function token(): Promise<string> {
  if (!jwt) {
    const c = creds();
    jwt = new JWT({ email: c.client_email, key: c.private_key, scopes: ["https://www.googleapis.com/auth/spreadsheets", "https://www.googleapis.com/auth/drive"] });
  }
  const t = await jwt.getAccessToken();
  if (!t.token) throw new HttpError(502, "Could not sign in to Google with the service account.");
  return t.token;
}

async function g(url: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(url, { ...init, headers: { Authorization: `Bearer ${await token()}`, "Content-Type": "application/json", ...(init.headers ?? {}) } });
  if (res.ok) return res;
  const body = await res.text().catch(() => "");
  if (res.status === 403 || res.status === 404)
    throw new HttpError(502, `Google refused access to the master sheet. Share it with ${serviceEmail()} as an Editor, and check that the Sheets and Drive APIs are enabled. (${res.status})`);
  if (res.status === 429) throw new HttpError(429, "Google is rate limiting requests. Wait a minute and try again.");
  throw new HttpError(502, `Google error ${res.status}: ${body.slice(0, 300)}`);
}

/** The master sheet as an .xlsx file, exactly as it is right now. */
export async function exportMaster(id: string): Promise<Uint8Array> {
  const res = await g(`https://www.googleapis.com/drive/v3/files/${id}/export?mimeType=${encodeURIComponent(XLSX_MIME)}`);
  return new Uint8Array(await res.arrayBuffer());
}

interface Tab { sheetId: number; title: string }
export async function listTabs(id: string): Promise<Tab[]> {
  const res = await g(`https://sheets.googleapis.com/v4/spreadsheets/${id}?fields=sheets(properties(sheetId,title))`);
  const j = (await res.json()) as { sheets: { properties: Tab }[] };
  return j.sheets.map((s) => s.properties);
}

export async function batchUpdate(id: string, requests: unknown[]): Promise<unknown[]> {
  const replies: unknown[] = [];
  for (let i = 0; i < requests.length; i += 250) {
    const res = await g(`https://sheets.googleapis.com/v4/spreadsheets/${id}:batchUpdate`, {
      method: "POST",
      body: JSON.stringify({ requests: requests.slice(i, i + 250) }),
    });
    const j = (await res.json()) as { replies?: unknown[] };
    replies.push(...(j.replies ?? []));
  }
  return replies;
}

/** Tab name -> sheetId, creating any tab that does not exist yet. */
export async function ensureTabs(id: string, names: string[]): Promise<Record<string, number>> {
  let tabs = await listTabs(id);
  const missing = names.filter((n) => !tabs.some((t) => t.title === n));
  if (missing.length) {
    await batchUpdate(id, missing.map((title) => ({ addSheet: { properties: { title } } })));
    tabs = await listTabs(id);
  }
  return Object.fromEntries(tabs.map((t) => [t.title, t.sheetId]));
}

const stamp = () => new Date().toISOString().slice(2, 16).replace(/[-:]/g, "").replace("T", "-"); // yymmdd-hhmm (UTC)

/** Hidden backup copies of the given tabs inside the same spreadsheet. Keeps the newest two sets. */
export async function backupTabs(id: string, ids: Record<string, number>, names: string[]): Promise<string> {
  const s = stamp();
  const renames: unknown[] = [];
  for (const name of names) {
    if (ids[name] === undefined) continue;
    const res = await g(`https://sheets.googleapis.com/v4/spreadsheets/${id}/sheets/${ids[name]}:copyTo`, {
      method: "POST",
      body: JSON.stringify({ destinationSpreadsheetId: id }),
    });
    const copy = (await res.json()) as { sheetId: number };
    renames.push({ updateSheetProperties: { properties: { sheetId: copy.sheetId, title: `Backup ${s} ${name}`, hidden: true }, fields: "title,hidden" } });
  }
  if (renames.length) await batchUpdate(id, renames);

  const tabs = await listTabs(id);
  const sets = [...new Set(tabs.filter((t) => t.title.startsWith("Backup ")).map((t) => t.title.split(" ")[1]))].sort().reverse();
  const drop = new Set(sets.slice(2));
  const del = tabs.filter((t) => t.title.startsWith("Backup ") && drop.has(t.title.split(" ")[1])).map((t) => ({ deleteSheet: { sheetId: t.sheetId } }));
  if (del.length) await batchUpdate(id, del);
  return s;
}
