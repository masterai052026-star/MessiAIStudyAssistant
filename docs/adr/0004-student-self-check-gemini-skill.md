# ADR-0004 — Student self-check with the family's Gemini skill

- **Date:** 2026-12-01
- **Status:** Accepted (owner, 2026-12-01). Supersedes [ADR-0003](0003-parent-operated-gemini-gem.md).
- **Deciders:** Project owner (parent/admin)

## Context
The owner asked to move "Chấm bài" from the admin area to the **student** account, so the child can see how many steps are right/wrong. Google replaced Gemini **Gems** with **skills**: a skill has no URL of its own; it is invoked in any Gemini chat by typing `/` (some accounts `@`) followed by the skill name, or applied automatically ([Gemini help](https://support.google.com/gemini/answer/18560919)). Gemini still refuses iframes (`X-Frame-Options: DENY`). Children under 13 may use the Gemini app only with a supervised (Family Link) Google account after a parent enables it ([Gemini help](https://support.google.com/gemini/answer/16109150)).

## Decision
- Student nav item **"Chấm bài"** → `/student/grading`: own submissions, evidence, Gemini panel, paste box. Admin page/nav removed.
- "Mở Gemini" opens `https://gemini.google.com/app` in a window docked to the right half; the prompt (copy button) starts with `<trigger><skill>` (e.g. `/cham-bai-lop5`), contains question, rubric, bounds, hint-first rules and asks for a ```json block in the import schema. **The parent's answer key is never included** (no leak to the student).
- Pasted reply → `extractJsonObject` (prefers the ```json block) → `validateImport` → stored as `grading_results.source = 'self_check'`, `status = 'pending_review'`, provisional, low confidence (migration 0002). Only the latest self-check stays pending.
- The student sees their self-check immediately (score, ✔/✘ step counts, hints) labelled "not confirmed by parent"; it does **not** count toward dashboards/mastery until the parent accepts it in Review (GRD-03 unchanged).
- Parent controls in Settings: enable/disable (default **off**; enabling requires a confirmation tick: supervised account + Google processing accepted), default skill name, per-subject skills, trigger `/` or `@`; suggested skill content shown for creating the skill. All changes and every "open Gemini" click are audited.
- The server never calls Gemini (AI-01 gating unchanged).

## Consequences
- Resolves D-08 as: **allowed**, owner-approved on 2026-12-01, conditional on a supervised child Google account with Gemini enabled in Family Link; the enable tick is the recorded approval (audit `settings.student_gemini`). BRD BC-02 is amended accordingly for this parent-enabled, student-operated use.
- Skill must exist in the child's Google account (created there or shared via the Gemini web app).
- Gemini availability for supervised accounts in Vietnam is not confirmed by Google's documentation (rollout is gradual); if unavailable the feature cannot be used, and parent grading still works.
- Popup blockers may require allowing pop-ups for the site.

## Superseded by
—
