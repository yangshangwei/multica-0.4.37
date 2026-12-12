#!/usr/bin/env python3
"""Run ten scripted delivery cases on disposable PostgreSQL and print JSONL.

Requires a local Docker engine, a cached pgvector/pgvector:pg17 image (or
AUDIT_PG_IMAGE), psql, Go, Git and Node. Real providers require an explicit
single case and MULTICA_RUN_REAL_AGENT_SMOKE=1. They may consume account quota.
"""
import argparse
from collections import Counter
import json
import os
from pathlib import Path
import re
import secrets
import signal
import subprocess
import sys
import tempfile
import time

ROOT = Path(__file__).resolve().parents[1]
CASES = tuple(f"{n:02}" for n in range(1, 11))
OPT_IN = "MULTICA_RUN_REAL_AGENT_SMOKE"


def options(argv):
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("--rounds", type=int, choices=(1, 2, 3), help="scripted repetitions (default 3)")
    parser.add_argument("--provider", choices=("claude", "codex"), help="one explicit real-provider run")
    parser.add_argument("--case", choices=CASES, help="required with --provider")
    args = parser.parse_args(argv)
    if bool(args.provider) != bool(args.case):
        parser.error("--provider and --case must be supplied together")
    if args.provider and (os.environ.get(OPT_IN) != "1" or args.rounds is not None):
        parser.error("real runs require MULTICA_RUN_REAL_AGENT_SMOKE=1 and do not accept --rounds")
    args.rounds = 1 if args.provider else args.rounds or 3
    return args


def environment(work):
    # Keep toolchain configuration. Never inherit a database, workspace,
    # production integration or provider choice from the caller.
    env = {k: v for k, v in os.environ.items() if k in {
        "PATH", "HOME", "USER", "LOGNAME", "SHELL", "LANG", "LC_ALL", "GOPATH", "GOROOT",
        "GOCACHE", "GOMODCACHE", "CGO_ENABLED", "DOCKER_HOST", "DOCKER_CONTEXT", "DOCKER_CONFIG",
        "HTTPS_PROXY", "HTTP_PROXY", "NO_PROXY", "SSL_CERT_FILE", "SSL_CERT_DIR",
    }}
    env.update(TMPDIR=str(work), GOFLAGS="", GOWORK="off", PGPASSFILE=os.devnull)
    return env


def command(env, *args, timeout=30, check=True):
    # Child logs can contain account details or a database DSN.
    result = subprocess.run(args, cwd=ROOT, env=env, stdin=subprocess.DEVNULL,
                            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                            text=True, errors="replace", timeout=timeout)
    if check and result.returncode:
        raise RuntimeError(f"{args[0]} failed with exit code {result.returncode}")
    return result


def run_tests(args, env):
    name = "TestDeliveryLabScript"
    if args.provider:
        name = "TestDeliveryLabReal"
        selected = ("OPENAI_API_KEY", "CODEX_API_KEY", "OPENAI_BASE_URL") if args.provider == "codex" else (
            "ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "ANTHROPIC_BASE_URL", "CLAUDE_CODE_OAUTH_TOKEN")
        env.update({k: os.environ[k] for k in (*selected, "MULTICA_DELIVERY_SMOKE_MODEL", OPT_IN) if k in os.environ})
        env.update(MULTICA_DELIVERY_SMOKE_PROVIDER=args.provider, MULTICA_DELIVERY_CASE=args.case)
    result = command(env, "go", "-C", "server", "test", "-tags=agentintegration", "./internal/handler",
                     "-run", f"^{name}$", f"-count={args.rounds}", "-v", "-timeout=15m", timeout=1000, check=False)
    if not report(result.stdout, args) or result.returncode:
        raise RuntimeError("delivery lab failed, skipped or emitted incomplete evidence")


def evidence(row):
    # The Go fixture emits synthetic identities, fixed tool commands, counters
    # and hashes. Exclude new fields until reviewed, especially provider text.
    record = {k: row[k] for k in (
        "case", "runner", "level", "requirement", "issue_id", "squad_version", "base",
        "status", "checks", "failure", "verified", "simulated_ci", "simulated_acceptance",
        "refreshes", "manual_interventions", "elapsed_ms") if k in row}
    if not re.fullmatch(r"[a-z0-9_]{0,100}", record["failure"]):
        record["failure"] = "unclassified_failure"
    turns = []
    for turn in row["turns"] or []:
        item = {k: turn[k] for k in (
            "Role", "Task", "Agent", "Trigger", "BriefHash", "Decision", "NextTask", "Comment",
            "Version", "Skills", "Actions", "Commands", "Refusals", "Worktree", "Branch", "Verdict",
            "Candidate", "Passed", "Failed", "Usage", "DurationMS") if k in turn}
        for field in ("MustFix", "Resolved"):
            item[field] = [ref if re.fullmatch(r"[A-Za-z0-9_-]{1,64}", ref) else "[redacted]"
                           for ref in turn.get(field) or []]
        turns.append(item)
    record["turns"] = turns
    return record


def report(log, args):
    name = "TestDeliveryLabReal" if args.provider else "TestDeliveryLabScript"
    level = "model_tools" if args.provider else "scripted_tools"
    expected = Counter({case: args.rounds for case in ([args.case] if args.provider else CASES)})
    observed = Counter()
    passed = 0
    ok = True
    for line in log.splitlines():
        stripped = line.strip()
        if stripped.startswith(("--- FAIL:", "--- SKIP:")):
            ok = False
        if stripped.startswith(f"--- PASS: {name} "):
            passed += 1
        match = re.fullmatch(r"feature_delivery_lab_integration_test\.go:\d+: DELIVERY_LAB (.+)", stripped)
        if not match:
            continue
        try:
            row = evidence(json.loads(match[1]))
            case = row["case"]
            if case not in expected or row["runner"] != (args.provider or "script") or row["level"] != level:
                ok = False
                continue
            observed[case] += 1
            row["round"] = observed[case]
            counters = [row[k] for k in ("elapsed_ms", "refreshes", "manual_interventions", "squad_version")]
            for turn in row["turns"]:
                counters.extend(turn[k] for k in ("Version", "DurationMS", "Passed", "Failed"))
                counters.extend(turn["Skills"].values())
                for usage in (turn["Usage"] or {}).values():
                    counters.extend(usage.values())
            if not all(type(n) is int and n >= 0 for n in counters):
                ok = False
                continue
            if row["verified"] is not True or row["failure"] or row["simulated_ci"] is not True or not row["turns"]:
                ok = False
            print(json.dumps(row, ensure_ascii=False, allow_nan=False, separators=(",", ":")), flush=True)
        except (ValueError, KeyError, TypeError, AttributeError):
            ok = False
    return ok and observed == expected and passed == args.rounds


def execute(args, work):
    env = environment(work)
    image = os.environ.get("AUDIT_PG_IMAGE", "pgvector/pgvector:pg17")
    if not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9./_:@-]*", image):
        raise RuntimeError("invalid local image reference")
    host = env.get("DOCKER_HOST")
    if not host or env.get("DOCKER_CONTEXT"):
        host = command(env, "docker", "context", "inspect", "--format", "{{.Endpoints.docker.Host}}").stdout.strip()
    if not host.startswith("unix://"):
        raise RuntimeError("a local Docker Unix socket is required")
    password = secrets.token_hex(24)
    database = "delivery_lab_" + secrets.token_hex(10)
    cidfile = work / "cid"
    try:
        command({**env, "POSTGRES_PASSWORD": password, "POSTGRES_DB": database},
                "docker", "run", "-d", "--rm", "--pull=never", "--cidfile", str(cidfile),
                "-e", "POSTGRES_PASSWORD", "-e", "POSTGRES_DB", "-p", "127.0.0.1::5432",
                "--tmpfs", "/var/lib/postgresql/data:rw", image, timeout=90)
        container = cidfile.read_text().strip()
        if not re.fullmatch("[a-f0-9]{64}", container):
            raise RuntimeError("invalid lab container identity")
        for _ in range(90):
            if command(env, "docker", "exec", container, "pg_isready", "-h", "127.0.0.1", "-U",
                       "postgres", "-d", database, check=False).returncode == 0:
                break
            time.sleep(1)
        else:
            raise RuntimeError("lab database startup timed out")
        address = command(env, "docker", "port", container, "5432/tcp").stdout.strip()
        if not re.fullmatch(r"127\.0\.0\.1:\d+", address):
            raise RuntimeError("unexpected lab database port mapping")
        port = address.split(":")[1]
        query = ("SELECT current_database(),current_user,system_identifier,"
                 "current_setting('server_version_num')::int/10000,"
                 "NOT EXISTS (SELECT FROM pg_tables WHERE schemaname='public'),"
                 "EXISTS (SELECT FROM pg_available_extensions WHERE name='vector') FROM pg_control_system()")
        probe = ["-X", "-w", "-U", "postgres", "-d", database, "-Atqc", query]
        internal = command(env, "docker", "exec", container, "psql", *probe).stdout.strip()
        external = command({**env, "PGPASSWORD": password}, "psql", "-h", "127.0.0.1", "-p", port, *probe).stdout.strip()
        if external != internal or not re.fullmatch(rf"{database}\|postgres\|\d+\|17\|t\|t", internal):
            raise RuntimeError("expected the empty PostgreSQL 17 lab database with pgvector")
        env["DATABASE_URL"] = f"postgresql://postgres:{password}@{address}/{database}?sslmode=disable"
        command(env, "go", "-C", "server", "run", "./cmd/migrate", "up", timeout=300)
        run_tests(args, env)
    finally:
        if cidfile.is_file():
            container = cidfile.read_text().strip()
            if re.fullmatch("[a-f0-9]{64}", container):
                command(env, "docker", "stop", "--time=5", container)


def main():
    args = options(sys.argv[1:])
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(143))
    try:
        with tempfile.TemporaryDirectory(prefix="multica-delivery-", dir="/tmp") as tmp:
            execute(args, Path(tmp).resolve(strict=True))
    except (OSError, subprocess.TimeoutExpired, RuntimeError) as err:
        reason = str(err) if isinstance(err, RuntimeError) else type(err).__name__
        print(f"delivery lab: {reason}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
