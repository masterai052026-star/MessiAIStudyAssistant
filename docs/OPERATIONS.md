# OPERATIONS

| Purpose | Status | Owner | Last updated | Requirement IDs | Open decisions |
|---|---|---|---|---|---|
| Ownership, monitoring, backup/restore, maintenance, runbooks | Draft | Project owner (parent/admin) | 2026-12-01 | ADM-01, AI-02, NFR-REL-1 | D-03 backups/hosting, D-07 retention |

## Ownership & support
Operator: the parent (project owner). Developer support: AI agents under AGENTS.md. Single-family service; no on-call.

## Service objectives (proposed, unconfirmed)
Availability: best effort on the home machine. Page p95 ≤ 2 s (PRD, profile TBD). Grading status within 2 s.

## Monitoring
- **Review queue / failed jobs:** Admin Dashboard "Needs attention" and Review filter *Needs attention*.
- **AI budget:** AI Usage page levels (60/80 warn, 90 restrict, 100 stop).
- **Audit:** Admin → Audit.
- **Server logs:** terminal running `npm run dev`/`start` (worker errors prefixed `[grading-worker]`, upload errors `[submissions]`). No external log shipping.

## Backup / restore (not yet active — R-005)
Proposed daily: `pg_dump -Fc -d "$DATABASE_URL" -f backups/slai-YYYYMMDD.dump` + copy `data/uploads/`; keep 14 days; monthly restore test into a scratch DB. Needs owner approval of location and retention.

## Runbooks
| Situation | Steps |
|---|---|
| Port 3002 busy | Nothing to do: `npm run dev` picks the next free port and prints the URL |
| `DATABASE_URL is not configured` | Run `npm run db:setup` (needs `PG_ADMIN_URL`) |
| Migration checksum mismatch | Someone edited an applied migration — revert the file; add a new migration instead |
| Job stuck in *queued* | Ensure the server is running (worker ticks every 5 s); open the submission page (status poll kicks the worker) |
| Job *failed* `provider_not_approved_for_child_data` | Expected safety block — switch Settings → mode to Manual or approve a provider (owner) |
| Student forgot password | Students → *Create password reset link* |
| Lost parent password | TBD — recovery path needs owner decision (DB access required) |

## Maintenance
Monthly: `npm audit`, dependency review, backup restore test (once enabled). Before upgrades: backup, read changelogs, run full checks.
