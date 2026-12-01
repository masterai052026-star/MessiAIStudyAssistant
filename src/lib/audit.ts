import { exec, pool, type Queryable } from "./db";

/** ADM-01: append-only audit trail. Never pass secrets or file contents in `detail`. */
export async function audit(
  actorId: number | null,
  action: string,
  entity?: string,
  entityId?: string | number,
  detail?: Record<string, unknown>,
  q: Queryable = pool(),
) {
  await exec(
    "INSERT INTO audit_log (actor_id, action, entity, entity_id, detail) VALUES ($1, $2, $3, $4, $5)",
    [actorId, action, entity ?? null, entityId === undefined ? null : String(entityId), detail ? JSON.stringify(detail) : null],
    q,
  );
}
