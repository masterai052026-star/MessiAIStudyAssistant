// Minimal .env reader/writer shared by scripts (no dependency). Values are never printed.
import fs from "node:fs";

export function readEnv(file = ".env") {
  const out = {};
  if (!fs.existsSync(file)) return out;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return out;
}

/** Set (value string) or remove (value null) keys, preserving other lines and comments. */
export function updateEnv(changes, file = ".env") {
  const lines = fs.existsSync(file) ? fs.readFileSync(file, "utf8").split(/\r?\n/) : [];
  const seen = new Set();
  const out = [];
  for (const line of lines) {
    const m = /^\s*([A-Z0-9_]+)\s*=/.exec(line);
    if (m && m[1] in changes) {
      seen.add(m[1]);
      if (changes[m[1]] !== null) out.push(`${m[1]}=${changes[m[1]]}`);
      continue;
    }
    out.push(line);
  }
  for (const [k, v] of Object.entries(changes)) if (!seen.has(k) && v !== null) out.push(`${k}=${v}`);
  fs.writeFileSync(file, out.join("\n").replace(/\n*$/, "\n"));
}

export function loadEnvIntoProcess(file = ".env") {
  for (const [k, v] of Object.entries(readEnv(file))) if (process.env[k] === undefined) process.env[k] = v;
}
