#!/usr/bin/env python3
"""Find the first free localhost port, starting at a default and counting upward.

Copy into the project's scripts/ folder. Standard library only (works for any stack).

  python scripts/find_port.py                      # prints first free port from 3000, e.g. 3002
  python scripts/find_port.py --start 5173         # other default port
  python scripts/find_port.py --write-env .env     # also sets PORT=<port> in .env (created if missing)
  python scripts/find_port.py --json               # {"port": 3002, "skipped": [3000, 3001], "url": ...}

A port counts as taken when something answers on it (127.0.0.1 or ::1) or when it cannot be bound
exclusively. The script never stops or kills the process that holds a port.
Exit codes: 0 = found, 1 = no free port in range.
"""
from __future__ import annotations

import argparse
import json
import os
import socket
import sys
from pathlib import Path


def answers(host: str, family: int, port: int) -> bool:
    try:
        with socket.socket(family, socket.SOCK_STREAM) as s:
            s.settimeout(0.3)
            return s.connect_ex((host, port)) == 0
    except OSError:
        return False


def can_bind(host: str, family: int, port: int) -> bool:
    try:
        s = socket.socket(family, socket.SOCK_STREAM)
    except OSError:
        return True  # address family unsupported on this machine (e.g. no IPv6)
    try:
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):  # Windows: avoid false "free" results
            s.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        s.bind((host, port))
        return True
    except OSError as e:
        # IPv6 not available on this host -> ignore; anything else means the port is in use
        return getattr(e, "errno", None) in (97, 10047, 99, 10049) and family == socket.AF_INET6
    finally:
        s.close()


def port_in_use(port: int) -> bool:
    if answers("127.0.0.1", socket.AF_INET, port) or answers("::1", socket.AF_INET6, port):
        return True
    return not (can_bind("0.0.0.0", socket.AF_INET, port) and can_bind("127.0.0.1", socket.AF_INET, port)
                and can_bind("::", socket.AF_INET6, port))


def write_env(path: Path, port: int, key: str):
    lines = path.read_text(encoding="utf-8").splitlines() if path.exists() else []
    new = f"{key}={port}"
    out, found = [], False
    for ln in lines:
        if ln.split("=", 1)[0].strip() == key:
            if found:
                continue
            out.append(new)
            found = True
        else:
            out.append(ln)
    if not found:
        out.append(new)
    content = "\n".join(out) + "\n"
    if path.exists() and path.read_text(encoding="utf-8") == content:
        return False
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(content, encoding="utf-8", newline="\n")
    os.replace(tmp, path)
    return True


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--start", type=int, default=3000, help="preferred port (default 3000)")
    ap.add_argument("--max-tries", type=int, default=100, help="how many ports to try upward (default 100)")
    ap.add_argument("--exclude", default="", help="comma-separated ports to skip (e.g. another app's reserved port)")
    ap.add_argument("--write-env", metavar="FILE", help="set KEY=<port> in this env file (never .env.example)")
    ap.add_argument("--key", default="PORT", help="env variable name (default PORT)")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    if not 1 <= a.start <= 65535:
        sys.exit("ERROR: --start must be 1-65535")
    exclude = {int(p) for p in a.exclude.split(",") if p.strip()}
    skipped = []
    for port in range(a.start, min(a.start + a.max_tries, 65536)):
        if port in exclude or port_in_use(port):
            skipped.append(port)
            continue
        changed = None
        if a.write_env:
            if Path(a.write_env).name == ".env.example":
                sys.exit("ERROR: do not write a machine-specific port into .env.example")
            changed = write_env(Path(a.write_env), port, a.key)
        if a.json:
            print(json.dumps({"port": port, "skipped": skipped, "url": f"http://localhost:{port}",
                              "env_updated": changed}))
        else:
            if skipped:
                print(f"ports in use: {', '.join(map(str, skipped))}", file=sys.stderr)
            if changed is not None:
                print(f"{a.write_env}: {a.key}={port} ({'updated' if changed else 'unchanged'})", file=sys.stderr)
            print(port)
        return
    print(f"ERROR: no free port in {a.start}-{a.start + a.max_tries - 1}", file=sys.stderr)
    sys.exit(1)


if __name__ == "__main__":
    main()
