#!/usr/bin/env python3
"""USDF v3.2 project utilities (single CLI).

Copy this file into the project's scripts/ folder during bootstrap. Requires Python 3.9+ and openpyxl.

Subcommands
  init-workbook    Create management/Project_Progress.xlsx (Dashboard, Tasks, Sessions, Risks, AI Usage).
  update-progress  Upsert tasks / risks / sessions / ai_usage rows by stable ID from a JSON change set.
  record-ai-usage  Upsert AI Usage rows keyed by (Session ID, Model) from JSON.
  sync-tasks       Regenerate TASKS.md from the workbook; writes only if content changed.
  checkpoint       update-progress + sync-tasks + targeted validation in one batch (use --close at session end).
  reconcile        Re-apply change sets left in management/.pending/ after a lock/failure.
  validate         Check required paths, workbook schema, IDs, status/date rules, TASKS.md consistency.

All writes: single writer lock, stale-write detection (sha256), temp file + reopen check, backup of the
prior version (management/.backup, last 10 kept), atomic replace, no-op when nothing changed.
On lock/failure the change set is kept in management/.pending/ and "SYNC PENDING" is reported.

Change set JSON (all keys optional):
{
  "tasks":    [{"Task ID": "T-001", "Status": "In Progress", "Progress %": 40, "Next Action": "..."}],
  "risks":    [{"Risk ID": "R-001", "Probability": 3, "Impact": 4, "Status": "Open"}],
  "sessions": [{"Session ID": "S-2026-12-01-01", "Start": "2026-12-01T09:00", "Task IDs": "T-001"}],
  "ai_usage": [{"Session ID": "S-2026-12-01-01", "Model": "model-x", "Input Tokens": 12000,
                "Metric Source/Quality": "Measured"}]
}
"Progress %" is given as 0-100. Dates: ISO "YYYY-MM-DD"; timestamps: ISO "YYYY-MM-DDTHH:MM".
Use null to clear a cell. Unknown metrics: omit them (stay blank), never send 0.
"""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import os
import shutil
import sys
from pathlib import Path

try:
    from openpyxl import Workbook, load_workbook
    from openpyxl.chart import BarChart, Reference
    from openpyxl.formatting.rule import CellIsRule, FormulaRule
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.utils import get_column_letter
    from openpyxl.worksheet.datavalidation import DataValidation
    from openpyxl.worksheet.table import Table, TableStyleInfo
except ImportError:  # pragma: no cover
    sys.exit("ERROR: openpyxl is required (pip install openpyxl)")

# ----------------------------------------------------------------------------- schema
TASK_COLS = ["Task ID", "Project", "Phase/Milestone", "Task", "Description/Acceptance Criteria",
             "Requirement IDs", "Owner", "Priority", "Status", "Progress %", "Planned Start",
             "Baseline Finish", "Actual Start", "Forecast Finish", "Actual Finish", "Estimated Effort",
             "Actual Effort", "Dependencies", "Blocker", "Next Action", "Evidence", "Updated At",
             "Schedule Status"]
SESSION_COLS = ["Session ID", "Agent/Operator", "Start", "End", "Task IDs", "Summary", "Changed Files",
                "Build/Test Results", "Blockers", "Next Actions", "Git Branch/Commit", "Sync Status"]
RISK_COLS = ["Risk ID", "Description", "Probability", "Impact", "Severity", "Owner", "Mitigation",
             "Due Date", "Status", "Related Task", "Updated At"]
AI_COLS = ["Session ID", "Date", "Agent/Harness", "Model", "Task IDs", "Context Capacity (tokens)",
           "Peak Context (tokens)", "Peak Context Usage %", "Input Tokens", "Output Tokens",
           "Cached Tokens", "Compaction Count", "Session Duration (minutes)", "Estimated Cost", "Currency",
           "Metric Source/Quality", "Result", "Notes"]
SHEETS = {"Tasks": TASK_COLS, "Sessions": SESSION_COLS, "Risks": RISK_COLS, "AI Usage": AI_COLS}
TABLE_NAMES = {"Tasks": "TasksTbl", "Sessions": "SessionsTbl", "Risks": "RisksTbl", "AI Usage": "AIUsageTbl"}
STATUSES = ["Not Started", "In Progress", "In Review", "Blocked", "Done", "Cancelled"]
ACTIVE_STATUSES = ["Not Started", "In Progress", "In Review", "Blocked"]
PRIORITIES = ["Critical", "High", "Medium", "Low"]
RISK_STATUSES = ["Open", "Mitigating", "Closed", "Accepted"]
SYNC_STATUSES = ["Synced", "Pending", "Failed", "Open"]
METRIC_QUALITY = ["Measured", "Estimated", "Unavailable", "Mixed"]
DATE_COLS = {"Planned Start", "Baseline Finish", "Actual Start", "Forecast Finish", "Actual Finish",
             "Due Date", "Date"}
DATETIME_COLS = {"Updated At", "Start", "End"}
FORMULA_COLS = {"Tasks": {"Schedule Status"}, "Risks": {"Severity"}, "AI Usage": {"Peak Context Usage %"}}
HIGH_RISK = 15  # severity = probability(1-5) x impact(1-5); >=15 is high

REQUIRED_PATHS = [
    "AGENTS.md", "CLAUDE.md", "GEMINI.md", "README.md", "TASKS.md", "HANDOVER.md", "CHANGELOG.md",
    ".gitignore",
    *[f"standards/{n}.md" for n in ["PROJECT_STRUCTURE", "DOCUMENTATION", "DEVELOPMENT", "CODING", "UI_UX",
                                    "TESTING", "SECURITY", "GIT_WORKFLOW", "DEPLOYMENT", "AI_COLLABORATION",
                                    "SESSION_MANAGEMENT", "PROJECT_MANAGEMENT", "LLM_RESOURCE_MANAGEMENT"]],
    *[f"docs/{n}.md" for n in ["PID", "BA", "BRD", "PRD", "SRS", "ARCHITECTURE", "TDD", "DATABASE", "API",
                               "UI_UX", "TESTING", "SECURITY", "DEPLOYMENT", "OPERATIONS", "ARTIFACT_REGISTER"]],
    "docs/adr/README.md", "management/Project_Progress.xlsx", "management/SESSION_LOG.md",
]
# src/ tests/ scripts/ may be mapped to native equivalents in docs/ARTIFACT_REGISTER.md
CORE_DIRS = ["src", "tests", "scripts"]

HEADER_FILL = PatternFill("solid", fgColor="1F4E78")
HEADER_FONT = Font(bold=True, color="FFFFFF")
RED = PatternFill("solid", fgColor="F8CBAD")
AMBER = PatternFill("solid", fgColor="FFE699")
ORANGE = PatternFill("solid", fgColor="F4B183")
GREEN = PatternFill("solid", fgColor="C6EFCE")
GREY = PatternFill("solid", fgColor="D9D9D9")
MAXROW = 1048576


# ----------------------------------------------------------------------------- helpers
def die(msg: str, code: int = 1):
    print(f"ERROR: {msg}", file=sys.stderr)
    sys.exit(code)


def sha256(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest() if p.exists() else ""


def col_letter(cols, name):
    return get_column_letter(cols.index(name) + 1)


def row_formula(sheet: str, col: str, r: int) -> str | None:
    if sheet == "Tasks" and col == "Schedule Status":
        I, L, N = (f"{col_letter(TASK_COLS, c)}{r}" for c in ("Status", "Baseline Finish", "Forecast Finish"))
        A = f"A{r}"
        return (f'=IF({A}="","",IF(OR({I}="Done",{I}="Cancelled"),"",'
                f'IF(AND({L}<>"",{L}<TODAY()),"Overdue",'
                f'IF(AND({N}<>"",{L}<>"",{N}>{L}),"Forecast Slip",'
                f'IF(AND({L}<>"",{L}-TODAY()<=7),"Due Soon","On Track")))))')
    if sheet == "Risks" and col == "Severity":
        P, I = (f"{col_letter(RISK_COLS, c)}{r}" for c in ("Probability", "Impact"))
        return f'=IF(AND(ISNUMBER({P}),ISNUMBER({I})),{P}*{I},"")'
    if sheet == "AI Usage" and col == "Peak Context Usage %":
        F, G = (f"{col_letter(AI_COLS, c)}{r}" for c in ("Context Capacity (tokens)", "Peak Context (tokens)"))
        return f'=IF(AND(ISNUMBER({F}),ISNUMBER({G}),{F}>0),{G}/{F},"")'
    return None


def to_cell_value(col: str, v):
    if v is None or v == "":
        return None
    if col in DATE_COLS and isinstance(v, str):
        return dt.date.fromisoformat(v[:10])
    if col in DATETIME_COLS and isinstance(v, str):
        return dt.datetime.fromisoformat(v)
    if col == "Progress %":
        f = float(v)
        if not 0 <= f <= 100:
            raise ValueError(f"Progress % must be 0-100, got {v}")
        return round(f / 100, 4)
    return v


def norm(v):
    if isinstance(v, dt.datetime):
        if v.time() == dt.time(0):  # Excel stores dates as midnight datetimes
            return v.date().isoformat()
        return v.replace(microsecond=0).isoformat()
    if isinstance(v, dt.date):
        return v.isoformat()
    if isinstance(v, float) and v.is_integer():
        return int(v)
    return v


def style_cell(cell, col):
    if col in DATE_COLS:
        cell.number_format = "yyyy-mm-dd"
    elif col in DATETIME_COLS:
        cell.number_format = "yyyy-mm-dd hh:mm"
    elif col in ("Progress %", "Peak Context Usage %"):
        cell.number_format = "0%"
    elif col == "Estimated Cost":
        cell.number_format = "#,##0.00"
    elif "Tokens" in col or "(tokens)" in col:
        cell.number_format = "#,##0"


# ----------------------------------------------------------------------------- workbook build
def build_sheet(wb, name, cols):
    ws = wb.create_sheet(name)
    ws.append(cols)
    for i, c in enumerate(cols, 1):
        h = ws.cell(1, i)
        h.fill, h.font = HEADER_FILL, HEADER_FONT
        h.alignment = Alignment(wrap_text=True, vertical="center")
        width = 14
        if c in ("Task", "Description/Acceptance Criteria", "Summary", "Description", "Mitigation",
                 "Next Action", "Next Actions", "Evidence", "Notes", "Changed Files", "Build/Test Results"):
            width = 40
        elif c in ("Phase/Milestone", "Blocker", "Blockers", "Dependencies", "Agent/Harness", "Model"):
            width = 22
        ws.column_dimensions[get_column_letter(i)].width = width
    ws.row_dimensions[1].height = 32
    ws.freeze_panes = "B2"
    # one blank template row so the table is valid; ignored everywhere because ID is blank
    for i, c in enumerate(cols, 1):
        f = row_formula(name, c, 2)
        cell = ws.cell(2, i, f)
        style_cell(cell, c)
    tbl = Table(displayName=TABLE_NAMES[name], ref=f"A1:{get_column_letter(len(cols))}2")
    tbl.tableStyleInfo = TableStyleInfo(name="TableStyleMedium2", showRowStripes=True)
    ws.add_table(tbl)
    return ws


def add_validation(ws, cols, col, values):
    L = col_letter(cols, col)
    dv = DataValidation(type="list", formula1='"' + ",".join(values) + '"', allow_blank=True,
                        showErrorMessage=True, errorTitle="Invalid value",
                        error="Allowed: " + ", ".join(values))
    dv.add(f"{L}2:{L}{MAXROW}")
    ws.add_data_validation(dv)


def build_dashboard(wb, project):
    ws = wb["Dashboard"]
    ws["A1"] = f"{project} — Project Dashboard"
    ws["A1"].font = Font(bold=True, size=14)
    ws["A2"] = "All values are formulas over the Tasks / Risks / AI Usage sheets. Do not type here."
    ws["A2"].font = Font(italic=True, color="666666")
    T = "Tasks!"
    A, I, J, W = "$A:$A", f"${col_letter(TASK_COLS,'Status')}:${col_letter(TASK_COLS,'Status')}", \
        f"${col_letter(TASK_COLS,'Progress %')}:${col_letter(TASK_COLS,'Progress %')}", \
        f"${col_letter(TASK_COLS,'Schedule Status')}:${col_letter(TASK_COLS,'Schedule Status')}"
    has_id = f'{T}{A},"<>",{T}{A},"<>Task ID"'
    rows = [
        ("Total tasks", f'=COUNTIFS({has_id})'),
        ("Active tasks (excl. Cancelled/Done)",
         "=" + "+".join(f'COUNTIFS({has_id},{T}{I},"{s}")' for s in ACTIVE_STATUSES)),
        ("Completed (Done)", f'=COUNTIFS({has_id},{T}{I},"Done")'),
        ("Blocked", f'=COUNTIFS({has_id},{T}{I},"Blocked")'),
        ("Overdue", f'=COUNTIF({T}{W},"Overdue")'),
        ("Due soon (7 days)", f'=COUNTIF({T}{W},"Due Soon")'),
        ("Forecast slippage", f'=COUNTIF({T}{W},"Forecast Slip")'),
        ("Overall progress (mean, excl. Cancelled)",
         f'=IFERROR(AVERAGEIFS({T}{J},{T}{A},"<>",{T}{A},"<>Task ID",{T}{I},"<>Cancelled"),"N/A")'),
        ("Open high-severity risks (>=15)",
         f'=COUNTIFS(Risks!$I:$I,"<>Closed",Risks!$E:$E,">={HIGH_RISK}")'),
    ]
    ws["A4"], ws["B4"] = "Metric", "Value"
    for r, (label, f) in enumerate(rows, 5):
        ws.cell(r, 1, label)
        c = ws.cell(r, 2, f)
        if "progress" in label.lower():
            c.number_format = "0%"
    ws["D4"], ws["E4"] = "Status", "Count"
    for r, s in enumerate(STATUSES, 5):
        ws.cell(r, 4, s)
        ws.cell(r, 5, f'=COUNTIFS({has_id},{T}{I},"{s}")')
    # AI usage summary (unknowns are blank, so SUM excludes them)
    ws["A16"] = "AI usage (measured/estimated values only; blanks = unknown)"
    ws["A16"].font = Font(bold=True)
    ai = [("Input tokens", "Input Tokens"), ("Output tokens", "Output Tokens"),
          ("Cached tokens", "Cached Tokens"), ("Compactions", "Compaction Count")]
    for r, (label, col) in enumerate(ai, 17):
        L = col_letter(AI_COLS, col)
        ws.cell(r, 1, label)
        ws.cell(r, 2, f"=SUM('AI Usage'!${L}:${L})").number_format = "#,##0"
    ws.cell(21, 1, "Max peak context usage")
    L = col_letter(AI_COLS, "Peak Context Usage %")
    ws.cell(21, 2, f"=IF(COUNT('AI Usage'!${L}:${L})=0,\"N/A\",MAX('AI Usage'!${L}:${L}))").number_format = "0%"
    ws["D16"], ws["E16"] = "Known cost by currency", "Amount"
    ws["D16"].font = ws["E16"].font = Font(bold=True)
    cur, cost = col_letter(AI_COLS, "Currency"), col_letter(AI_COLS, "Estimated Cost")
    for r, c in enumerate(["USD", "VND", "EUR"], 17):
        ws.cell(r, 4, c)
        ws.cell(r, 5, f"=SUMIFS('AI Usage'!${cost}:${cost},'AI Usage'!${cur}:${cur},D{r})").number_format = "#,##0.00"
    ws["D20"] = "(Add currency codes in column D to extend. Never sum across currencies.)"
    ws["D20"].font = Font(italic=True, color="666666")
    # milestone summary: names in A, filled by update-progress as new milestones appear
    ws["A24"], ws["B24"], ws["C24"], ws["D24"], ws["E24"] = "Milestone", "Tasks", "Done", "Mean progress", "Blocked"
    for c in "ABCDE":
        ws[f"{c}24"].font = Font(bold=True)
    for c in ("A4", "B4", "D4", "E4"):
        ws[c].font = Font(bold=True)
    ws.column_dimensions["A"].width = 40
    ws.column_dimensions["B"].width = 14
    ws.column_dimensions["D"].width = 26
    ws.column_dimensions["E"].width = 14
    ensure_chart(ws)


def milestone_row_formulas(ws, r):
    C = f"Tasks!${col_letter(TASK_COLS,'Phase/Milestone')}:${col_letter(TASK_COLS,'Phase/Milestone')}"
    I = f"Tasks!${col_letter(TASK_COLS,'Status')}:${col_letter(TASK_COLS,'Status')}"
    J = f"Tasks!${col_letter(TASK_COLS,'Progress %')}:${col_letter(TASK_COLS,'Progress %')}"
    ws.cell(r, 2, f"=COUNTIFS({C},A{r},{I},\"<>Cancelled\")")
    ws.cell(r, 3, f"=COUNTIFS({C},A{r},{I},\"Done\")")
    ws.cell(r, 4, f"=IFERROR(AVERAGEIFS({J},{C},A{r},{I},\"<>Cancelled\"),\"N/A\")").number_format = "0%"
    ws.cell(r, 5, f"=COUNTIFS({C},A{r},{I},\"Blocked\")")


def ensure_chart(ws):
    # openpyxl drops charts when loading a workbook, so the status chart is re-created on every save.
    ws._charts = []
    ch = BarChart()
    ch.title, ch.y_axis.title = "Tasks by status", "Count"
    ch.legend = None
    ch.add_data(Reference(ws, min_col=5, min_row=4, max_row=4 + len(STATUSES)), titles_from_data=True)
    ch.set_categories(Reference(ws, min_col=4, min_row=5, max_row=4 + len(STATUSES)))
    ch.height, ch.width = 7, 14
    ws.add_chart(ch, "G4")


def init_workbook(path: Path, project: str, force: bool):
    if path.exists() and not force:
        die(f"{path} already exists; refusing to overwrite (use --force only with owner approval)")
    wb = Workbook()
    wb.active.title = "Dashboard"
    for name, cols in SHEETS.items():
        build_sheet(wb, name, cols)
    t, s, r, a = wb["Tasks"], wb["Sessions"], wb["Risks"], wb["AI Usage"]
    add_validation(t, TASK_COLS, "Status", STATUSES)
    add_validation(t, TASK_COLS, "Priority", PRIORITIES)
    add_validation(s, SESSION_COLS, "Sync Status", SYNC_STATUSES)
    add_validation(r, RISK_COLS, "Status", RISK_STATUSES)
    for c in ("Probability", "Impact"):
        L = col_letter(RISK_COLS, c)
        dv = DataValidation(type="whole", operator="between", formula1="1", formula2="5", allow_blank=True,
                            showErrorMessage=True, error="Scale 1 (very low) - 5 (very high)")
        dv.add(f"{L}2:{L}{MAXROW}")
        r.add_data_validation(dv)
    add_validation(a, AI_COLS, "Metric Source/Quality", METRIC_QUALITY)
    pL = col_letter(TASK_COLS, "Progress %")
    dv = DataValidation(type="decimal", operator="between", formula1="0", formula2="1", allow_blank=True,
                        showErrorMessage=True, error="Progress must be 0%-100%")
    dv.add(f"{pL}2:{pL}{MAXROW}")
    t.add_data_validation(dv)
    # conditional formatting
    last = get_column_letter(len(TASK_COLS))
    St, Sc = col_letter(TASK_COLS, "Status"), col_letter(TASK_COLS, "Schedule Status")
    rng = f"A2:{last}{MAXROW}"
    t.conditional_formatting.add(rng, FormulaRule(formula=[f'${St}2="Blocked"'], fill=RED))
    t.conditional_formatting.add(rng, FormulaRule(formula=[f'${Sc}2="Overdue"'], fill=ORANGE))
    t.conditional_formatting.add(rng, FormulaRule(formula=[f'${St}2="Done"'], fill=GREEN))
    t.conditional_formatting.add(rng, FormulaRule(formula=[f'${St}2="Cancelled"'], fill=GREY))
    t.conditional_formatting.add(f"{Sc}2:{Sc}{MAXROW}", FormulaRule(formula=[f'${Sc}2="Due Soon"'], fill=AMBER))
    rl = get_column_letter(len(RISK_COLS))
    r.conditional_formatting.add(f"A2:{rl}{MAXROW}",
                                 FormulaRule(formula=[f'AND($I2<>"Closed",ISNUMBER($E2),$E2>={HIGH_RISK})'], fill=RED))
    U = col_letter(AI_COLS, "Peak Context Usage %")
    ur = f"{U}2:{U}{MAXROW}"
    a.conditional_formatting.add(ur, FormulaRule(formula=[f'AND(ISNUMBER({U}2),{U}2>=0.7)'], fill=RED, stopIfTrue=True))
    a.conditional_formatting.add(ur, FormulaRule(formula=[f'AND(ISNUMBER({U}2),{U}2>=0.6)'], fill=ORANGE, stopIfTrue=True))
    a.conditional_formatting.add(ur, FormulaRule(formula=[f'AND(ISNUMBER({U}2),{U}2>=0.5)'], fill=AMBER, stopIfTrue=True))
    ws = wb.create_sheet("Legend")
    ws.append(["Item", "Definition"])
    for row in [
        ("Status", "Not Started (0%), In Progress (0-99%), In Review (0-99%), Blocked (keeps verified %), "
                   "Done (100%, Actual Finish + Evidence required), Cancelled (excluded from progress)"),
        ("Overall progress", "Mean of Progress % over non-cancelled tasks (USDF default)"),
        ("Schedule Status", "Overdue = active and past Baseline Finish; Forecast Slip = Forecast > Baseline; "
                            "Due Soon = Baseline within 7 days"),
        ("Risk scale", f"Probability and Impact 1-5; Severity = P x I; high >= {HIGH_RISK}"),
        ("AI context alerts", "Peak Context Usage %: amber >= 50%, orange >= 60% (mandatory compaction), red >= 70%"),
        ("Unknown metrics", "Leave blank / N/A, never 0. Label Metric Source/Quality."),
    ]:
        ws.append(row)
    ws.column_dimensions["A"].width, ws.column_dimensions["B"].width = 22, 110
    for c in ws[1]:
        c.fill, c.font = HEADER_FILL, HEADER_FONT
    build_dashboard(wb, project)
    wb.calculation.fullCalcOnLoad = True
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp.xlsx")
    wb.save(tmp)
    check_workbook(load_workbook(tmp))
    os.replace(tmp, path)
    print(f"created {path} (sheets: Dashboard, Tasks, Sessions, Risks, AI Usage, Legend)")


# ----------------------------------------------------------------------------- read / write
def headers(ws):
    return [c.value for c in ws[1]]


def check_workbook(wb):
    errs = []
    for name, cols in {"Dashboard": None, **SHEETS}.items():
        if name not in wb.sheetnames:
            errs.append(f"missing sheet {name}")
            continue
        if cols:
            missing = [c for c in cols if c not in headers(wb[name])]
            if missing:
                errs.append(f"{name}: missing columns {missing}")
    if errs:
        raise RuntimeError("; ".join(errs))


def data_rows(ws):
    """Yield (row_index, dict) for rows with a non-empty ID."""
    hdr = headers(ws)
    for r in range(2, ws.max_row + 1):
        v = ws.cell(r, 1).value
        if v not in (None, ""):
            yield r, {h: ws.cell(r, i + 1).value for i, h in enumerate(hdr)}


def find_row(ws, key_cols, rec):
    hdr = headers(ws)
    idx = [hdr.index(k) + 1 for k in key_cols]
    for r in range(2, ws.max_row + 1):
        if all(str(ws.cell(r, i).value or "") == str(rec[k]) for i, k in zip(idx, key_cols)):
            return r
    return None


def first_free_row(ws):
    for r in range(2, ws.max_row + 2):
        if ws.cell(r, 1).value in (None, ""):
            # free only if the whole row (except formula columns) is empty
            if all(ws.cell(r, c).value in (None, "") or str(ws.cell(r, c).value).startswith("=")
                   for c in range(1, ws.max_column + 1)):
                return r
    return ws.max_row + 1


def extend_table(ws, sheet, r):
    tbl = ws.tables[TABLE_NAMES[sheet]]
    start, end = tbl.ref.split(":")
    endcol = "".join(ch for ch in end if ch.isalpha())
    endrow = int("".join(ch for ch in end if ch.isdigit()))
    if r > endrow:
        tbl.ref = f"{start}:{endcol}{r}"
        if tbl.autoFilter is not None:
            tbl.autoFilter.ref = tbl.ref


def upsert(ws, sheet, key_cols, rec, now, changes):
    cols = headers(ws)
    for k in key_cols:
        if not rec.get(k):
            raise ValueError(f"{sheet}: record missing key {k}: {rec}")
    unknown = [k for k in rec if k not in cols]
    if unknown:
        raise ValueError(f"{sheet}: unknown columns {unknown}")
    ro = [k for k in rec if k in FORMULA_COLS.get(sheet, set())]
    if ro:
        raise ValueError(f"{sheet}: {ro} are formula columns and cannot be written")
    r = find_row(ws, key_cols, rec)
    new = r is None
    if new:
        r = first_free_row(ws)
    changed = []
    for k, v in rec.items():
        val = to_cell_value(k, v)
        cell = ws.cell(r, cols.index(k) + 1)
        if norm(cell.value) != norm(val):
            cell.value = val
            style_cell(cell, k)
            changed.append(k)
    if not changed:
        return
    if "Updated At" in cols and "Updated At" not in rec:
        cell = ws.cell(r, cols.index("Updated At") + 1)
        cell.value = now
        style_cell(cell, "Updated At")
    if new:
        for c in FORMULA_COLS.get(sheet, ()):
            ws.cell(r, cols.index(c) + 1, row_formula(sheet, c, r))
            style_cell(ws.cell(r, cols.index(c) + 1), c)
        extend_table(ws, sheet, r)
    changes.append(f"{sheet}:{'/'.join(str(rec[k]) for k in key_cols)} {'added' if new else 'updated'} "
                   f"[{', '.join(changed)}]")


def sync_milestones(wb):
    ws, t = wb["Dashboard"], wb["Tasks"]
    known = {ws.cell(r, 1).value for r in range(25, ws.max_row + 1)} - {None}
    r = 25
    while ws.cell(r, 1).value not in (None, ""):
        r += 1
    for _, row in data_rows(t):
        m = row.get("Phase/Milestone")
        if m and m not in known:
            ws.cell(r, 1, m)
            milestone_row_formulas(ws, r)
            known.add(m)
            r += 1


def validate_change_set(cs):
    for t in cs.get("tasks", []):
        st = t.get("Status")
        if st is not None and st not in STATUSES:
            raise ValueError(f"task {t.get('Task ID')}: invalid status {st!r}")
        if st == "Done":
            if t.get("Progress %", 100) != 100:
                raise ValueError(f"task {t['Task ID']}: Done requires Progress % = 100")
        if st == "Not Started" and t.get("Progress %", 0) not in (0, None):
            raise ValueError(f"task {t['Task ID']}: Not Started requires Progress % = 0")
        if st in ("In Progress", "In Review") and t.get("Progress %") == 100:
            raise ValueError(f"task {t['Task ID']}: {st} must be < 100%")
    for a in cs.get("ai_usage", []):
        for k, v in a.items():
            if v == 0 and k in ("Input Tokens", "Output Tokens", "Peak Context (tokens)") \
                    and a.get("Metric Source/Quality") != "Measured":
                raise ValueError(f"ai_usage {a.get('Session ID')}: 0 for {k} without Measured source; "
                                 f"omit unknown metrics instead")


class Lock:
    def __init__(self, mgmt: Path):
        self.p = mgmt / ".usdf.lock"

    def __enter__(self):
        try:
            fd = os.open(self.p, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
            os.write(fd, f"{os.getpid()} {dt.datetime.now().isoformat()}".encode())
            os.close(fd)
        except FileExistsError:
            raise RuntimeError(f"another writer holds {self.p} (remove it only if that writer is dead)")
        return self

    def __exit__(self, *a):
        try:
            self.p.unlink()
        except FileNotFoundError:
            pass


def excel_locked(path: Path) -> bool:
    if (path.parent / f"~${path.name}").exists():
        return True
    try:
        with open(path, "r+b"):
            return False
    except PermissionError:
        return True
    except FileNotFoundError:
        return False


def save_pending(mgmt: Path, cs, reason):
    d = mgmt / ".pending"
    d.mkdir(parents=True, exist_ok=True)
    p = d / f"pending-{dt.datetime.now().strftime('%Y%m%dT%H%M%S%f')}.json"
    p.write_text(json.dumps({"reason": reason, "changes": cs}, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"SYNC PENDING: {reason}\n  change set kept at {p}; record it in HANDOVER.md and reconcile before new work")
    return p


def apply_change_set(root: Path, cs: dict, expect_sha: str | None = None) -> list[str]:
    wbp = root / "management" / "Project_Progress.xlsx"
    mgmt = wbp.parent
    if not wbp.exists():
        die(f"{wbp} not found; run init-workbook first")
    validate_change_set(cs)
    try:
        if excel_locked(wbp):
            raise RuntimeError("workbook is open/locked (close Excel and retry)")
        with Lock(mgmt):
            before = sha256(wbp)
            if expect_sha and expect_sha != before:
                raise RuntimeError("stale write: workbook changed since it was read")
            wb = load_workbook(wbp)
            check_workbook(wb)
            now = dt.datetime.now().replace(second=0, microsecond=0)
            changes: list[str] = []
            for rec in cs.get("tasks", []):
                upsert(wb["Tasks"], "Tasks", ["Task ID"], rec, now, changes)
            for rec in cs.get("risks", []):
                upsert(wb["Risks"], "Risks", ["Risk ID"], rec, now, changes)
            for rec in cs.get("sessions", []):
                upsert(wb["Sessions"], "Sessions", ["Session ID"], rec, now, changes)
            for rec in cs.get("ai_usage", []):
                upsert(wb["AI Usage"], "AI Usage", ["Session ID", "Model"], rec, now, changes)
            if not changes:
                return []
            sync_milestones(wb)
            ensure_chart(wb["Dashboard"])
            wb.calculation.fullCalcOnLoad = True
            tmp = wbp.with_name(wbp.stem + ".tmp.xlsx")
            wb.save(tmp)
            check_workbook(load_workbook(tmp))  # reopen check
            if sha256(wbp) != before:
                tmp.unlink()
                raise RuntimeError("stale write: workbook was modified by someone else during update")
            bdir = mgmt / ".backup"
            bdir.mkdir(exist_ok=True)
            shutil.copy2(wbp, bdir / f"Project_Progress.{dt.datetime.now().strftime('%Y%m%dT%H%M%S')}.xlsx")
            for old in sorted(bdir.glob("Project_Progress.*.xlsx"))[:-10]:
                old.unlink()
            os.replace(tmp, wbp)
            return changes
    except (RuntimeError, PermissionError, OSError) as e:
        save_pending(mgmt, cs, str(e))
        sys.exit(3)


# ----------------------------------------------------------------------------- TASKS.md
def schedule_status(row, today):
    st = row.get("Status")
    if st in ("Done", "Cancelled"):
        return ""
    b, f = row.get("Baseline Finish"), row.get("Forecast Finish")
    b = b.date() if isinstance(b, dt.datetime) else b
    f = f.date() if isinstance(f, dt.datetime) else f
    if b and b < today:
        return "Overdue"
    if b and f and f > b:
        return "Forecast Slip"
    if b and (b - today).days <= 7:
        return "Due Soon"
    return "On Track"


def render_tasks_md(wb) -> str:
    today = dt.date.today()
    rows = [row for _, row in data_rows(wb["Tasks"]) if row.get("Status") in ACTIVE_STATUSES
            or row.get("Status") in (None, "")]
    order = {s: i for i, s in enumerate(["Blocked", "In Progress", "In Review", "Not Started"])}
    rows.sort(key=lambda x: (order.get(x.get("Status") or "Not Started", 9), str(x["Task ID"])))
    esc = lambda v: ("" if v is None else str(norm(v))).replace("|", "\\|").replace("\n", " ")
    out = ["# TASKS — active task snapshot", "",
           "> Generated by `scripts/usdf_tools.py sync-tasks` from `management/Project_Progress.xlsx`.",
           "> Do not edit by hand; the workbook is authoritative. Schedule flags are relative to the generation day.",
           ""]
    if not rows:
        out.append("_No active tasks._")
    else:
        out += ["| ID | Task | Status | % | Owner | Baseline | Schedule | Blocker | Next action |",
                "|---|---|---|---|---|---|---|---|---|"]
        for x in rows:
            p = x.get("Progress %")
            pct = f"{round(p * 100)}%" if isinstance(p, (int, float)) else ""
            out.append("| " + " | ".join(esc(v) for v in [
                x["Task ID"], x.get("Task"), x.get("Status") or "Not Started", pct, x.get("Owner"),
                x.get("Baseline Finish"), schedule_status(x, today), x.get("Blocker"), x.get("Next Action")]) + " |")
    return "\n".join(out) + "\n"


def sync_tasks(root: Path) -> bool:
    wb = load_workbook(root / "management" / "Project_Progress.xlsx")
    content = render_tasks_md(wb)
    p = root / "TASKS.md"
    if p.exists() and p.read_text(encoding="utf-8") == content:
        return False
    tmp = p.with_suffix(".md.tmp")
    tmp.write_text(content, encoding="utf-8", newline="\n")
    os.replace(tmp, p)
    return True


# ----------------------------------------------------------------------------- validation
def validate(root: Path, ids: set[str] | None = None, paths=True) -> list[str]:
    errs, warns = [], []
    if paths:
        for p in REQUIRED_PATHS:
            if not (root / p).exists():
                errs.append(f"missing required path: {p}")
        reg = root / "docs" / "ARTIFACT_REGISTER.md"
        regtxt = reg.read_text(encoding="utf-8") if reg.exists() else ""
        for d in CORE_DIRS:
            if not (root / d).is_dir() and f"{d}/" not in regtxt:
                errs.append(f"missing {d}/ and no mapping in docs/ARTIFACT_REGISTER.md")
        ag = root / "AGENTS.md"
        if ag.exists():
            t = ag.read_text(encoding="utf-8")
            if "LLM_RESOURCE_MANAGEMENT.md" not in t:
                errs.append("AGENTS.md does not reference standards/LLM_RESOURCE_MANAGEMENT.md")
            if "60%" not in t:
                errs.append("AGENTS.md does not record the 60% mandatory compaction threshold")
            if "USDF" not in t:
                warns.append("AGENTS.md does not state the USDF version")
        gi = root / ".gitignore"
        if (root / ".env").exists() and (not gi.exists() or ".env" not in gi.read_text(encoding="utf-8")):
            errs.append(".env exists but is not ignored in .gitignore")
    wbp = root / "management" / "Project_Progress.xlsx"
    if wbp.exists():
        wb = load_workbook(wbp)
        try:
            check_workbook(wb)
        except RuntimeError as e:
            errs.append(str(e))
            wb = None
        if wb:
            seen = {}
            for sheet, key in (("Tasks", "Task ID"), ("Risks", "Risk ID"), ("Sessions", "Session ID")):
                ids_seen = set()
                for r, row in data_rows(wb[sheet]):
                    k = str(row[key])
                    if k in ids_seen:
                        errs.append(f"{sheet}: duplicate {key} {k} (row {r})")
                    ids_seen.add(k)
                seen[sheet] = ids_seen
            pairs = set()
            for r, row in data_rows(wb["AI Usage"]):
                pk = (row["Session ID"], row.get("Model"))
                if pk in pairs:
                    errs.append(f"AI Usage: duplicate (Session ID, Model) {pk} row {r}")
                pairs.add(pk)
            for r, row in data_rows(wb["Tasks"]):
                tid = str(row["Task ID"])
                if ids is not None and tid not in ids:
                    continue
                st, p = row.get("Status"), row.get("Progress %")
                pre = f"Tasks:{tid}"
                if st not in STATUSES:
                    errs.append(f"{pre} invalid/missing Status {st!r}")
                if p is not None and not (isinstance(p, (int, float)) and 0 <= p <= 1):
                    errs.append(f"{pre} Progress % must be 0-100%")
                if st == "Done":
                    if p != 1:
                        errs.append(f"{pre} Done but Progress % != 100%")
                    if not row.get("Actual Finish"):
                        errs.append(f"{pre} Done without Actual Finish")
                    if not row.get("Evidence"):
                        errs.append(f"{pre} Done without Evidence")
                if st == "Not Started" and p not in (None, 0):
                    errs.append(f"{pre} Not Started with progress > 0")
                if st in ("In Progress", "In Review") and p == 1:
                    errs.append(f"{pre} {st} at 100% (use Done with evidence)")
                if row.get("Actual Finish") and st != "Done" and st != "Cancelled":
                    errs.append(f"{pre} has Actual Finish but status {st}")
                a, f = row.get("Actual Start"), row.get("Actual Finish")
                if a and f and f < a:
                    errs.append(f"{pre} Actual Finish before Actual Start")
                for dep in str(row.get("Dependencies") or "").replace(";", ",").split(","):
                    dep = dep.strip()
                    if dep and dep not in seen["Tasks"]:
                        warns.append(f"{pre} dependency {dep} not found")
            tm = root / "TASKS.md"
            if tm.exists() and tm.read_text(encoding="utf-8") != render_tasks_md(wb):
                errs.append("TASKS.md is out of sync with the workbook (run sync-tasks)")
    pend = root / "management" / ".pending"
    if pend.exists() and any(pend.glob("*.json")):
        errs.append(f"unreconciled pending sync files in {pend}")
    for w in warns:
        print(f"WARN: {w}")
    return errs


# ----------------------------------------------------------------------------- CLI
def load_json(p):
    return json.loads(Path(p).read_text(encoding="utf-8-sig"))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--root", default=".", help="project root (default: current directory)")
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("init-workbook")
    p.add_argument("--project", required=True)
    p.add_argument("--force", action="store_true")
    p = sub.add_parser("update-progress")
    p.add_argument("changes")
    p.add_argument("--expect-sha")
    p = sub.add_parser("record-ai-usage")
    p.add_argument("records", help="JSON file: list of AI Usage records or {'ai_usage': [...]}")
    sub.add_parser("sync-tasks")
    p = sub.add_parser("checkpoint")
    p.add_argument("changes")
    p.add_argument("--close", action="store_true", help="session closure: require session End")
    p = sub.add_parser("validate")
    p.add_argument("--ids", help="comma-separated task IDs for targeted validation")
    p.add_argument("--workbook-only", action="store_true")
    sub.add_parser("reconcile", help="re-apply management/.pending change sets (oldest first)")
    sub.add_parser("sha", help="print workbook sha256 (pass to --expect-sha for stale-write protection)")
    a = ap.parse_args()
    root = Path(a.root).resolve()
    wbp = root / "management" / "Project_Progress.xlsx"

    if a.cmd == "init-workbook":
        init_workbook(wbp, a.project, a.force)
    elif a.cmd == "sha":
        print(sha256(wbp))
    elif a.cmd in ("update-progress", "record-ai-usage", "checkpoint"):
        data = load_json(getattr(a, "changes", None) or a.records)
        cs = {"ai_usage": data} if isinstance(data, list) else data
        if a.cmd == "record-ai-usage":
            cs = {"ai_usage": cs.get("ai_usage", [])}
        if a.cmd == "checkpoint" and a.close:
            sess = cs.get("sessions", [])
            if not sess or not all(s.get("End") for s in sess):
                die("--close requires a sessions record with End (actual session end time)")
        try:
            changes = apply_change_set(root, cs, getattr(a, "expect_sha", None))
        except ValueError as e:
            die(str(e), 2)
        print("workbook: no changes (no-op)" if not changes else "workbook updated:\n  " + "\n  ".join(changes))
        if a.cmd == "checkpoint":
            print("TASKS.md: regenerated" if sync_tasks(root) else "TASKS.md: unchanged")
            ids = {str(t["Task ID"]) for t in cs.get("tasks", [])}
            errs = validate(root, ids=ids, paths=False)
            print("validation: OK (targeted)" if not errs else "validation FAILED:\n  " + "\n  ".join(errs))
            print("note: formulas recalculate when Excel opens the file (fullCalcOnLoad); "
                  "cached formula values were not verified by this script")
            sys.exit(1 if errs else 0)
    elif a.cmd == "reconcile":
        files = sorted((root / "management" / ".pending").glob("pending-*.json"))
        if not files:
            print("nothing pending")
        for f in files:
            cs = load_json(f)["changes"]
            f.rename(f.with_suffix(".applying"))  # avoid re-queuing the same file on failure
            try:
                changes = apply_change_set(root, cs)
            except SystemExit:  # apply_change_set already re-queued it as a new pending file
                f.with_suffix(".applying").unlink()
                raise
            except ValueError as e:
                f.with_suffix(".applying").rename(f)
                die(f"{f.name}: {e}", 2)
            f.with_suffix(".applying").unlink()
            print(f"{f.name}: " + ("no-op" if not changes else f"{len(changes)} record(s) applied"))
        if files:
            print("TASKS.md: regenerated" if sync_tasks(root) else "TASKS.md: unchanged")
    elif a.cmd == "sync-tasks":
        print("TASKS.md: regenerated" if sync_tasks(root) else "TASKS.md: unchanged")
    elif a.cmd == "validate":
        ids = set(a.ids.split(",")) if a.ids else None
        errs = validate(root, ids=ids, paths=not a.workbook_only)
        if errs:
            print("FAILED:\n  " + "\n  ".join(errs))
            sys.exit(1)
        print("OK")


if __name__ == "__main__":
    main()
