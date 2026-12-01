# Standard — LLM_RESOURCE_MANAGEMENT (USDF 3.2 §12–13)

## Context thresholds (utilization = occupied / effective context capacity reported by the tool)
| Range | Action |
|---|---|
| < 40 % | Normal; load only relevant material |
| 40–49 % | Monitor; trim unnecessary context |
| 50–59 % | Warning: checkpoint if state changed; prepare compaction |
| **60–69 %** | **Mandatory compaction**: pause, flush changes since last checkpoint, compact or start a fresh session |
| 70–79 % | Critical: stop new work, checkpoint and recover |
| ≥ 80 % | Emergency: preserve state, fresh session |

Check at session start, before large reads/outputs, after major tasks, at checkpoints. Anticipate crossings.

## Persist before compact; verify after
1. Save edits; `git status`; record branch/commit/uncommitted files in HANDOVER (no unauthorized commits).
2. `usdf_tools.py checkpoint` with only unsaved changes.
3. Compact / fresh session.
4. Reload AGENTS.md, HANDOVER.md, TASKS.md; verify repo + DB migration state; resume only when consistent. Still ≥ 60 % → reduce context or fresh session.

## Capabilities actually available in this harness (Claude Code, VS Code extension — verified 2026-12-01)
- **Telemetry:** `/context` command shows context usage to the *user*; the agent cannot read a numeric percentage itself. Per-session token counts are not exposed to the agent → AI Usage rows record `Metric Source/Quality = Unavailable` unless the user supplies `/context` or `/cost` figures.
- **Compaction:** `/compact` is user-triggered; automatic compaction exists in the harness but its threshold is not configurable/verified from inside the session. The agent asks the user to run `/compact` at ≥ 60 %.
- Consequence: checkpoint at every task boundary (limitation, not a completed control).

## Model routing (by capability tier, no hard-coded vendor model names)
- Fast/low-cost tier: formatting, docs, tracker updates.
- Balanced tier: routine coding, tests, debugging.
- Advanced reasoning tier: architecture, security-sensitive code (auth, RBAC, uploads, AI gating), complex defects. Critical changes get an independent review + owner approval.
If switching is unavailable, recommend it rather than claiming it.

## Token & cost controls
Targeted reads (ranges, grep), bounded outputs, no repeated full-repo reads, no blind retries (after 2 failures reassess). Respect any owner budget. Subscription charges are not per-session API costs.

## AI usage recording
One AI Usage row per session/model (upsert, never sum cumulative snapshots); input/output/cached tokens separately; unknown = blank; label Measured/Estimated/Unavailable; record currency and pricing basis for costs.

**Verify:** AGENTS.md links here and states the 60 % rule; AI Usage rows have a source label.
