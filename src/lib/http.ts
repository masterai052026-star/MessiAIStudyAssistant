/** CSRF defence for route handlers: state-changing requests must come from this origin. */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** Cookie carrying a one-time invite/reset link to the Students page. */
export const LINK_COOKIE = "slai_link";
