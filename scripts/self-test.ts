/**
 * Quick checks of the app's own logic, with no database and no files needed.
 * Run:  npx tsx scripts/self-test.ts
 * It checks loco id cleaning, the ignore list rule, the dashboard's day and month buckets,
 * the progress percentages and the run progress stream.
 */
import assert from "node:assert/strict";
import { normalizeLocoId } from "../src/lib/unique/normalize";
import { dropIgnored } from "../src/lib/ignored";
import { buildDays, buildMonths } from "../src/lib/dashboard";
import { percentFor, STAGES } from "../src/lib/progress-stages";
import { streamRun } from "../src/lib/progress";
import { readRunStream } from "../src/lib/progress-client";

let passed = 0;
const check = (name: string, fn: () => void | Promise<void>) =>
  Promise.resolve(fn()).then(() => { passed++; console.log("  ok  ", name); }, (e) => { console.error("  FAIL", name, "\n      ", e.message); process.exitCode = 1; });

(async () => {
  await check("loco ids are cleaned to one format", () => {
    assert.equal(normalizeLocoId("12345.0"), "12345");
    assert.equal(normalizeLocoId(" ab-77 "), "AB-77");
    assert.equal(normalizeLocoId("loco"), null);
  });

  await check("the ignore list drops every spelling of an ignored loco", () => {
    const rows = ["12345", "12345.0", " 12345 ", "30208", "ab-77", "99999"].map((loco) => ({ loco }));
    const r = dropIgnored(rows, (x) => x.loco, new Set(["12345", "AB-77"]));
    assert.deepEqual(r.kept.map((x) => x.loco), ["30208", "99999"]);
    assert.deepEqual(r.ignoredIds, ["12345", "AB-77"]);
    assert.equal(r.ignoredCount, 4);
    assert.equal(dropIgnored(rows, (x) => x.loco, new Set()).kept.length, rows.length);
  });

  await check("dashboard day buckets count runs on the right day (Indian time)", () => {
    const now = Date.parse("2026-12-10T10:00:00Z");
    const days = buildDays([
      { tool: "ltt", status: "done", created_at: "2026-12-10T08:00:00Z" },
      { tool: "radtx", status: "done", created_at: "2026-12-10T09:00:00Z" },
      { tool: "ltt", status: "failed", created_at: "2026-12-09T20:00:00Z" }, // 10 Dec, 1:30 am in India
      { tool: "ltt", status: "done", created_at: "2026-11-01T00:00:00Z" }, // outside the window
    ], 14, now);
    const today = days[days.length - 1];
    assert.equal(days.length, 14);
    assert.deepEqual([today.key, today.ltt, today.radtx, today.failed], ["2026-12-10", 1, 1, 1]);
  });

  await check("dashboard month buckets", () => {
    const now = Date.parse("2026-12-10T10:00:00Z");
    const m = buildMonths([{ tool: "ltt", status: "done", created_at: "2026-11-30T19:00:00Z" }, { tool: "radtx", status: "failed", created_at: "2026-12-02T05:00:00Z" }], [{ at: "2026-12-05T05:00:00Z" }, { at: "2026-07-01T05:00:00Z" }], 6, now);
    assert.deepEqual(m.map((x) => x.key), ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]);
    assert.equal(m[5].ltt, 1);      // 30 Nov 19:00 UTC is 1 Dec in India
    assert.equal(m[5].failed, 1);
    assert.equal(m[5].added, 1);
    assert.equal(m[0].added, 1);
  });

  await check("progress percentages only go forward through the stages", () => {
    const order = ["packing", "uploading", "starting", "downloading", "unpacking", "reading", "calculating", "building", "saving"];
    let last = -1;
    for (const s of order) { const p = percentFor({ stage: s, done: 0, total: 10 }); assert.ok(p >= last, `${s} went backwards`); last = p; }
    assert.ok(percentFor({ stage: "reading", done: 10, total: 10 }) <= STAGES.reading.to);
  });

  await check("a run streams progress, then its result", async () => {
    const seen: string[] = [];
    const res = streamRun(async (emit) => { emit({ stage: "reading", done: 1, total: 2 }); emit({ stage: "reading", done: 2, total: 2 }); return { ok: 1 }; });
    const out = await readRunStream<{ ok: number }>(res, (p) => seen.push(p.stage));
    assert.deepEqual(out, { ok: 1 });
    assert.ok(seen.includes("reading"));
  });

  await check("an error during a run reaches the screen as a message", async () => {
    const res = streamRun(async () => { throw new Error("Every loco in these files is on the admin ignore list, so nothing was processed."); });
    await assert.rejects(readRunStream(res, () => undefined), /ignore list/);
  });

  console.log(process.exitCode ? "\nSome checks failed." : `\nAll ${passed} checks passed.`);
})();
