// I18N-01: every key exists in both languages, no empty strings, placeholders match, no missing keys in code.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { messages, type MsgKey } from "@/i18n/messages";

const keys = Object.keys(messages.vi) as MsgKey[];
const vars = (s: string) => (s.match(/\{[a-z_]+\}/g) ?? []).sort().join(",");

function sources(): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.tsx?$/.test(e.name)) out.push(fs.readFileSync(p, "utf8"));
    }
  };
  walk(path.resolve("src"));
  return out;
}

describe("messages", () => {
  it("vi and en have identical key sets", () => expect(Object.keys(messages.en).sort()).toEqual([...keys].sort()));
  it("no empty translations", () => {
    for (const l of ["vi", "en"] as const) for (const k of keys) expect(messages[l][k].trim(), `${l}:${k}`).not.toBe("");
  });
  it("placeholders match between languages", () => {
    for (const k of keys) expect(vars(messages.en[k]), k).toBe(vars(messages.vi[k]));
  });
  it("every literal t(\"key\") used in src exists", () => {
    const used = new Set<string>();
    for (const src of sources()) for (const m of src.matchAll(/\bt\(\s*"([a-zA-Z0-9_.]+)"/g)) used.add(m[1]);
    expect([...used].filter((k) => !(k in messages.vi))).toEqual([]);
  });
  it("every error/ok flash code used in redirects has a message", () => {
    const codes = new Set<string>();
    for (const src of sources()) {
      // literal codes only (skip ${...} interpolations and doc comments)
      for (const m of src.matchAll(/[?&](error|ok)=([a-z_]+)(?![a-z_]*\$\{)/g)) {
        if (m[2] === "code") continue;
        codes.add(`${m[1] === "error" ? "err" : "ok"}.${m[2]}`);
      }
      for (const m of src.matchAll(/fail\([^,()]+,\s*"([a-z_]+)"\)/g)) codes.add(`err.${m[1]}`);
      for (const m of src.matchAll(/done\([^,()]+,\s*"([a-z_]+)"\)/g)) codes.add(`ok.${m[1]}`);
    }
    expect([...codes].filter((k) => !(k in messages.vi))).toEqual([]);
  });
  it("every API error code returned by /api/submissions has a scan label", () => {
    const src = fs.readFileSync(path.resolve("src/app/api/submissions/route.ts"), "utf8");
    const codes = new Set<string>([...src.matchAll(/err\("([a-z_]+)"/g)].map((m) => m[1]));
    for (const c of ["unsupported_type", "too_large", "empty"]) codes.add(c); // from checkFile()
    expect([...codes].filter((c) => !(`scan.err_${c}` in messages.vi))).toEqual([]);
  });
});
