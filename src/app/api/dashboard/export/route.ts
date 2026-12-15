import ExcelJS from "exceljs";
import { handle } from "@/lib/api";
import { requireMe } from "@/lib/auth";
import { loadDashboard } from "@/lib/dashboard";

export const runtime = "nodejs";
export const maxDuration = 60;

const HEAD = { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: "FF0B2F86" } };

function sheet(wb: ExcelJS.Workbook, name: string, headers: string[], rows: (string | number)[][], widths: number[]) {
  const ws = wb.addWorksheet(name);
  ws.addRow(headers).eachCell((c) => { c.fill = HEAD; c.font = { bold: true, color: { argb: "FFFFFFFF" }, name: "Arial", size: 10 }; c.alignment = { horizontal: "center" }; });
  for (const r of rows) ws.addRow(r).eachCell((c) => { c.font = { name: "Arial", size: 10 }; });
  widths.forEach((w, i) => (ws.getColumn(i + 1).width = w));
  ws.views = [{ state: "frozen", ySplit: 1 }];
  return ws;
}

/** The dashboard's numbers as an Excel file: summary, firms, runs per day and per month, and recent runs. */
export async function GET() {
  return handle(async () => {
    const me = await requireMe();
    const d = await loadDashboard(me);
    const wb = new ExcelJS.Workbook();
    const pct = (n: number) => (d.total ? Math.round((n / d.total) * 1000) / 10 : 0);

    sheet(wb, "Summary", ["Item", "Value"], [
      ["Unique locos", d.total], [`${d.primaryName} locos`, d.primaryCount], [`${d.primaryName} share (%)`, pct(d.primaryCount)],
      ["Added in the last 7 days", d.addedWeek], ["Runs in the last 14 days", d.runs14], ["Failed runs in the last 14 days", d.failed14],
      ["Exported", new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })],
    ], [34, 22]);
    sheet(wb, "Firms", ["Firm", "Unique locos", "Share (%)"], d.firms.map((f) => [f.name, f.count, pct(f.count)]), [26, 16, 14]);
    sheet(wb, "Runs per day", ["Date", "Daily Loco Trails", "RadTx NMS", "Failed"], d.days.map((x) => [x.key, x.ltt, x.radtx, x.failed]), [16, 20, 14, 10]);
    sheet(wb, "Per month", ["Month", "Daily Loco Trails", "RadTx NMS", "Failed", "New unique locos"], d.months.map((m) => [m.key, m.ltt, m.radtx, m.failed, m.added]), [12, 20, 14, 10, 18]);
    sheet(wb, "Recent runs", ["When", "Tool", "Input", "Status"], d.recent.map((r) => [new Date(r.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }), r.tool === "ltt" ? "Daily Loco Trails" : "RadTx NMS", r.name, r.status]), [22, 20, 40, 12]);

    const bytes = new Uint8Array((await wb.xlsx.writeBuffer()) as ArrayBuffer);
    const day = new Date().toISOString().slice(0, 10);
    return new Response(Buffer.from(bytes), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="Dashboard_${day}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  });
}
