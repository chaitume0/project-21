"""Headless reference run of the ORIGINAL RadTx logic. Only change: the section comes from the Station list."""
import sys, types, importlib.util, os, tempfile, re
from pathlib import Path
from datetime import datetime
import xlrd, openpyxl
from openpyxl import load_workbook, Workbook

# stub tkinter so the original module imports
tk = types.ModuleType("tkinter"); tk.Tk = object; tk.filedialog = None; tk.messagebox = None
sys.modules["tkinter"] = tk

spec = importlib.util.spec_from_file_location("radtx_orig", "/mnt/user-data/uploads/1794478124527_RadTxNmsTool.py")
R = importlib.util.module_from_spec(spec); spec.loader.exec_module(R)

# ---- Station list -> station -> (short, long)
LONG = {"NR1":"NR1-Lucknow","NR":"NR2-Delhi","VS-URN":"WR2-Section (VS-URN)","ST-UBR":"WR2-Section (ST-UBR)",
        "GVD-VR":"WR2-Section (GVD-VR)","DHD-KIZ":"WR1-Section (DHD-KIZ)","NAD-DHD-BIO":"CR-Section (NAD-BIO)","GDA-BRCY":"CR-Section (GDA-BRCY)"}
wb = load_workbook("/mnt/user-data/uploads/1794482643134_Stations_list_.xlsx", data_only=True)
STATION = {}
for ws in wb.worksheets:
    for r in ws.iter_rows(min_row=2, max_col=2, values_only=True):
        if r[1] not in (None, ""):
            STATION[str(r[1]).strip().upper().replace("_", "-")] = ws.title
        if r[0] not in (None, ""):
            sid = r[0]; sid = str(int(sid)) if isinstance(sid, float) and sid.is_integer() else str(sid).strip()
            STATION.setdefault(sid.upper(), ws.title)
R.SECTION_MAPPINGS = dict(LONG)          # short name -> long name for Sheet3

# ---- .xls -> .xlsx without LibreOffice (cell text kept as text)
_cache = {}
def fast_convert(soffice, source, temp_dir):
    source = Path(source)
    if source.suffix.lower() == ".xlsx": return source
    key = str(source)
    if key in _cache: return _cache[key]
    b = xlrd.open_workbook(str(source)); s = b.sheet_by_index(0)
    out = Workbook(); w = out.active
    for r in range(s.nrows):
        w.append([s.cell_value(r, c) for c in range(s.ncols)])
    dest = Path(temp_dir) / f"{len(_cache)}_{source.stem}.xlsx"; out.save(dest)
    _cache[key] = dest; return dest
R.convert_to_xlsx = fast_convert

FOLDER_ALIAS = {"NR DELHI": "NR", "NR LKO": "NR1"}
unknown = {}
def read_multi(main_folder, soffice, temp_dir, cfg):
    skipped = []
    main_path = Path(main_folder)
    section_dirs = [p for p in main_path.iterdir() if p.is_dir()] or [main_path]
    data = {}
    for section_dir in section_dirs:
        folder = section_dir.name
        files = []
        for ext in ("*.xls", "*.xlsx", "*.xlsm"): files.extend(section_dir.rglob(ext))
        for fp in files:
            if fp.name.startswith("~$"): continue
            try:
                rp = R.convert_to_xlsx(soffice, fp, temp_dir)
                w = load_workbook(rp, read_only=True, data_only=True)
                try:
                    for sheet in w.worksheets:
                        hdr = None
                        for rn, row in enumerate(sheet.iter_rows(min_row=1, max_row=min(20, sheet.max_row), values_only=True), start=1):
                            h = list(row)
                            c = (R.find_column(h, ["stationid","stationcode","station"]), R.find_column(h, ["direction","dir"]),
                                 R.find_column(h, ["locoid","loco"]), R.find_column(h, ["percentage","percent"]),
                                 R.find_column(h, ["from","date","trialdate"]))
                            if all(x is not None for x in c): hdr = rn; sc, dc, lc, pc, tc = c; break
                        if hdr is None: continue
                        for row in sheet.iter_rows(min_row=hdr + 1, values_only=True):
                            loco = R.normalize_loco(row[lc] if lc < len(row) else "")
                            station = R.clean_text(row[sc] if sc < len(row) else "").upper()
                            direction = R.normalize_direction(row[dc] if dc < len(row) else "")
                            pct = R.as_float(row[pc] if pc < len(row) else None)
                            dv = R.extract_date_from_timestamp(row[tc] if tc < len(row) else None)
                            if not loco or not station or direction not in {"Nominal", "Reverse"} or not dv: continue
                            section = STATION.get(station.replace("_", "-"))
                            if section is None:
                                section = FOLDER_ALIAS.get(folder, folder); unknown[station] = unknown.get(station, 0) + 1
                            data.setdefault(loco, {}).setdefault(dv, {})[(section, direction, station)] = pct
                finally: w.close()
            except Exception as exc: skipped.append(f"{fp}: {exc}")
    results, ignored = {}, {}
    for loco, dates in data.items():
        results[loco] = {}
        for dv, dd in dates.items():
            trav, bad = {}, {}
            for (sec, d, st), pct in dd.items():
                k = (sec, d); trav[k] = trav.get(k, 0) + 1
                if pct is not None and pct < cfg["min_pct"]: bad[k] = bad.get(k, 0) + 1
            elig = {k for k, n in trav.items() if n > cfg["min_stations"]}
            is_bad, secs = False, set()
            for (sec, d), n in bad.items():
                if (sec, d) in elig and n > cfg["bad_stations"]: is_bad = True; secs.add(sec)
            results[loco][dv] = (is_bad, secs)
            for k, n in trav.items():
                if n <= cfg["min_stations"]: ignored[k] = n
    return results, set(data), skipped, ignored

def run(master, folder, makes, out, cfg=None):
    cfg = cfg or {"min_pct": 90, "min_stations": 2, "bad_stations": 3}
    with tempfile.TemporaryDirectory() as td:
        results, all_locos, skipped, ignored = read_multi(folder, None, td, cfg)
        w = load_workbook(master)
        s1 = w["Sheet1"] if "Sheet1" in w.sheetnames else w[w.sheetnames[0]]
        hr, lcol = R.find_loco_column(s1)
        s2 = R.ensure_sheet2(w)
        for loco in sorted(all_locos, key=R.loco_sort_key):
            lrow = R.find_loco_row(s1, lcol, loco)
            for dt in sorted(results[loco], key=lambda d: datetime.strptime(d, "%d/%m/%y")):
                is_bad, secs = results[loco][dt]
                if lrow:
                    tc = R.insert_date_in_order(s1, lrow, dt, start_col=lcol + 1)
                    R.ensure_trial_header(s1, hr, tc)
                    cell = s1.cell(row=lrow, column=tc)
                    if tc > lcol + 1 and R.cell_is_writable(s1.cell(row=lrow, column=tc - 1)):
                        R.copy_cell_style(s1.cell(row=lrow, column=tc - 1), cell)
                    R.set_result_cell(cell, dt, is_bad)
                else:
                    R.add_sheet2_row(s2, loco, dt, makes.get(loco, ""), is_bad)
        R.rebuild_sheet3_multi_date(w, results, makes)
        w.save(out)
    bad = {l for l, d in results.items() if any(v[0] for v in d.values())}
    stats = dict(locos=len(all_locos), trials=sum(len(d) for d in results.values()), bad_locos=len(bad), ignored=len(ignored), skipped=len(skipped), unknown_stations=dict(unknown))
    return stats

if __name__ == "__main__":
    # makes from the old company list (same source the TS test uses)
    cb = xlrd.open_workbook("/mnt/user-data/uploads/1794480730389_company_list.xls").sheet_by_index(0)
    ALIAS = {"GTRONICS": "GGTRONICS"}
    makes = {}
    for i in range(1, cb.nrows):
        r = cb.row_values(i)
        if r[2] in ("", None): continue
        loco = str(int(r[2])); m = str(r[1]).strip().upper()
        makes.setdefault(loco, ALIAS.get(m, m))
    import json
    json.dump(makes, open("/home/claude/radtx_test/makes.json", "w"))
    st = run("/mnt/user-data/uploads/1794807693497_Master_Sheet.xlsx", "/home/claude/radtx/data", makes, "/home/claude/radtx_test/ref_out.xlsx")
    print(st)
