// Starts Next.js on the PORT chosen by scripts/find_port.py (written to .env). Default 3002.
//   node scripts/run-next.mjs dev|start
import { spawn } from "node:child_process";
import { loadEnvIntoProcess } from "./lib-env.mjs";

loadEnvIntoProcess();
const mode = process.argv[2] === "start" ? "start" : "dev";
const port = process.env.PORT || "3002";
console.log(`Smart Learning AI -> http://localhost:${port}`);
const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", mode, "-p", port], { stdio: "inherit", env: process.env });
child.on("exit", (code) => process.exit(code ?? 0));
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
