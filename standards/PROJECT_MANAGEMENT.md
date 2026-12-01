# Standard — PROJECT_MANAGEMENT (USDF 3.2 §9)

**Authoritative tracker:** `management/Project_Progress.xlsx` (Dashboard, Tasks, Sessions, Risks, AI Usage + Legend). `TASKS.md` is generated from it — never edit by hand.

**Tool:** `scripts/usdf_tools.py` (Python 3.9+, `openpyxl` installed in project `.venv/`):
```
.venv/Scripts/python scripts/usdf_tools.py init-workbook --project "Smart Learning AI"   # once; refuses to overwrite
.venv/Scripts/python scripts/usdf_tools.py checkpoint changes.json [--close]           # upsert by ID + TASKS.md + validate
.venv/Scripts/python scripts/usdf_tools.py update-progress changes.json
.venv/Scripts/python scripts/usdf_tools.py sync-tasks
.venv/Scripts/python scripts/usdf_tools.py reconcile                                    # re-apply management/.pending/
.venv/Scripts/python scripts/usdf_tools.py validate
.venv/Scripts/python scripts/usdf_tools.py sha
```
Change-set format: see the script docstring (`tasks`, `risks`, `sessions`, `ai_usage`; keys = column names; `Progress %` 0–100; ISO dates).

**Status rules:** Not Started (0 %) · In Progress / In Review (0–99 %) · Blocked (keep verified %) · Done (100 %, Actual Finish + Evidence required) · Cancelled (excluded). Reopen → In Progress with reason. Baseline Finish changes only with approved rebaseline. Unknown dates stay blank.

**IDs:** tasks `T-001…`, risks `R-001…`, sessions `S-YYYY-MM-DD-NN`. Risk severity = probability (1–5) × impact (1–5); ≥ 15 high.

**Effort vs duration:** Estimated/Actual Effort in hours of work; calendar dates separately. Time zone: Asia/Ho_Chi_Minh (assumed, D-06).

**Verify:** `usdf_tools.py validate` → OK; Dashboard formulas show no errors (recalculation verified only when opened in Excel/LibreOffice).

**Exceptions:** never maintain a second task list; owner-approved effort-weighted progress must be documented here first.
