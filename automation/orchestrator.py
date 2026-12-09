#!/usr/bin/env python3
"""
INNOVA AIR CONDITION — Overnight Autonomous Orchestrator
Coordinates Codex CLI, GPT-OSS 20B (Ollama), and system tasks.
"""

import json, os, sys, time, subprocess, signal, datetime, traceback
import urllib.request, urllib.error
from pathlib import Path

# ─── Paths ──────────────────────────────────────────────────────────────────
ROOT = Path(__file__).parent.parent
AUTO = Path(__file__).parent
LOGS = AUTO / "logs"
SHOTS = AUTO / "screenshots"
STATE_FILE = AUTO / "state.json"
CONFIG_FILE = AUTO / "config.json"
STOP_FLAG = AUTO / "stop.flag"
PROGRESS_FILE = AUTO / "PROGRESS.md"
BUGS_FILE = AUTO / "BUGS.md"
HANDOFF_FILE = AUTO / "HANDOFF.md"
REPORT_FILE = AUTO / "OVERNIGHT_REPORT.md"

LOGS.mkdir(exist_ok=True)
SHOTS.mkdir(exist_ok=True)

# ─── Logging ────────────────────────────────────────────────────────────────
LOG_PATH = LOGS / f"orchestrator-{datetime.datetime.now().strftime('%Y%m%d-%H%M%S')}.log"

def ts():
    return datetime.datetime.now().strftime("%H:%M:%S")

def log(msg, level="INFO"):
    line = f"[{ts()}] [{level}] {msg}"
    print(line, flush=True)
    with open(LOG_PATH, "a", encoding="utf-8") as f:
        f.write(line + "\n")

def log_err(msg):
    log(msg, "ERROR")

def log_ok(msg):
    log(msg, " OK ")

# ─── Config & State ─────────────────────────────────────────────────────────
def load_config():
    with open(CONFIG_FILE, encoding="utf-8") as f:
        return json.load(f)

def load_state():
    if STATE_FILE.exists():
        with open(STATE_FILE, encoding="utf-8") as f:
            return json.load(f)
    return {"started_at": ts(), "current_task": None, "completed": [], "failed": [], "blocked": [], "bug_tracker": {}}

def save_state(state):
    with open(STATE_FILE, "w", encoding="utf-8") as f:
        json.dump(state, f, indent=2)

# ─── Helpers ────────────────────────────────────────────────────────────────
def run(cmd, timeout=120, cwd=None, capture=True):
    """Run a shell command, return (returncode, stdout, stderr)."""
    try:
        r = subprocess.run(
            cmd, shell=True, timeout=timeout,
            capture_output=capture, text=True,
            cwd=str(cwd or ROOT)
        )
        return r.returncode, r.stdout or "", r.stderr or ""
    except subprocess.TimeoutExpired:
        log_err(f"Command timed out ({timeout}s): {cmd[:80]}")
        return -1, "", "TIMEOUT"
    except Exception as e:
        log_err(f"Command error: {e}")
        return -1, "", str(e)

def git_has_changes():
    code, out, _ = run("git status --porcelain")
    return bool(out.strip())

def git_commit_push(msg, branch):
    if not git_has_changes():
        log("No changes to commit")
        return True
    code, out, err = run(f'git add -A && git commit -m "{msg}\n\nCo-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>"')
    if code != 0:
        log_err(f"Commit failed: {err}")
        return False
    code, out, err = run(f"git push origin {branch}")
    if code != 0:
        log_err(f"Push failed: {err}")
        return False
    log_ok(f"Committed and pushed: {msg[:50]}")
    return True

def wait_for_ci(repo, branch, timeout=300):
    """Poll GitHub Actions until CI completes or timeout."""
    log(f"Waiting for CI on {branch}...")
    deadline = time.time() + timeout
    while time.time() < deadline:
        time.sleep(20)
        code, out, _ = run(f"gh run list --branch {branch} --limit 1 --json status,conclusion,url --jq '.[0]'", timeout=30)
        if code != 0:
            continue
        try:
            data = json.loads(out.strip())
            status = data.get("status", "")
            conclusion = data.get("conclusion", "")
            log(f"CI status: {status} / {conclusion}")
            if status == "completed":
                return conclusion == "success", data.get("url", "")
        except:
            pass
    log_err("CI wait timed out")
    return False, ""

def stop_requested():
    return STOP_FLAG.exists()

# ─── Ollama (GPT-OSS local) ─────────────────────────────────────────────────
def ask_ollama(prompt, cfg, timeout=120):
    """Ask GPT-OSS 20B via Ollama for analysis."""
    payload = json.dumps({
        "model": cfg["ollama_model"],
        "prompt": prompt,
        "stream": False,
        "options": {"num_predict": 500, "temperature": 0.3}
    }).encode()
    try:
        req = urllib.request.Request(
            cfg["ollama_url"],
            data=payload,
            headers={"Content-Type": "application/json"},
            method="POST"
        )
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read())
            return data.get("response", "").strip()
    except Exception as e:
        log_err(f"Ollama error: {e}")
        return ""

# ─── Codex CLI ──────────────────────────────────────────────────────────────
def run_codex(prompt, cfg, images=None, use_local=False, timeout=600):
    """Run Codex CLI non-interactively with auto-approval.
    Note: --approve-for-me already uses workspace-write sandbox; don't combine with -s.
    """
    if use_local:
        cmd = f'codex exec --oss --local-provider ollama --approve-for-me -C "{ROOT}"'
    else:
        cmd = f'codex exec --approve-for-me -C "{ROOT}"'

    if images:
        for img in images:
            cmd += f' -i "{img}"'

    # Write prompt to temp file and pipe it
    prompt_file = LOGS / "current-prompt.txt"
    with open(prompt_file, "w", encoding="utf-8") as f:
        f.write(prompt)

    out_file = LOGS / "codex-last-output.txt"
    full_cmd = f'type "{prompt_file}" | {cmd} - --output-last-message "{out_file}"'

    log(f"Running Codex: {prompt[:80]}...")
    code, stdout, stderr = run(full_cmd, timeout=timeout, capture=False)

    result = ""
    if out_file.exists():
        result = out_file.read_text(encoding="utf-8", errors="replace")

    if code == 0:
        log_ok("Codex task completed")
    else:
        log_err(f"Codex exited with code {code}")

    return code == 0, result

# ─── Task Executors ─────────────────────────────────────────────────────────
def exec_git_task(task, cfg, state):
    tid = task["id"]
    if tid == "T01":
        branch = cfg["overnight_branch"]
        log(f"Creating branch {branch} from main...")
        # Stash any changes first
        run("git stash -u")
        run("git checkout main")
        run("git pull origin main")
        code, _, err = run(f"git checkout -b {branch}")
        if code != 0 and "already exists" not in err:
            code, _, _ = run(f"git checkout {branch}")
        log_ok(f"On branch {branch}")
        return True
    elif tid == "T07":
        branch = cfg["overnight_branch"]
        if git_has_changes():
            git_commit_push("chore: overnight automation checkpoint", branch)
        code, _, err = run(f"git push -u origin {branch}")
        if code != 0 and "already up to date" not in err.lower():
            log_err(f"Push failed: {err}")
            return False
        ci_pass, url = wait_for_ci(cfg["github_repo"], branch)
        log(f"CI {'PASSED' if ci_pass else 'FAILED'}: {url}")
        return ci_pass
    elif tid == "T08":
        branch = cfg["overnight_branch"]
        log("Creating PR...")
        code, out, err = run(
            f'gh pr create --base main --head {branch} '
            f'--title "feat: Overnight autonomous - visual transformation + fixes" '
            f'--body "Automated overnight development session.\n\n- Dark glassmorphism visual transformation\n- AI Assistant fixes\n- Push notifications RLS fix\n- Responsive testing\n\n🤖 Generated with [Claude Code](https://claude.com/claude-code)"'
        )
        if code == 0:
            log_ok(f"PR created: {out.strip()}")
            return True
        elif "already exists" in (err or "").lower():
            log_ok("PR already exists")
            return True
        else:
            log_err(f"PR failed: {err}")
            return False
    return True

def exec_report_task(state, cfg):
    completed = state.get("completed", [])
    failed = state.get("failed", [])
    blocked = state.get("blocked", [])
    started = state.get("started_at", "unknown")
    now = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    report = f"""# OVERNIGHT REPORT — INNOVA AIR CONDITION
Generated: {now} (America/Puerto_Rico)
Session started: {started}

## Summary
- Tasks completed: {len(completed)}
- Tasks failed: {len(failed)}
- Tasks blocked: {len(blocked)}

## Completed Tasks
{chr(10).join(f'- {t}' for t in completed) or 'None'}

## Failed Tasks
{chr(10).join(f'- {t}' for t in failed) or 'None'}

## Blocked Tasks
{chr(10).join(f'- {t}' for t in blocked) or 'None'}

## Screenshots
See: automation/screenshots/

## Logs
See: automation/logs/

## Status
- Branch: {cfg.get('overnight_branch', 'unknown')}
- Repo: {cfg.get('github_repo', 'unknown')}
- Log file: {LOG_PATH}
"""
    with open(REPORT_FILE, "w", encoding="utf-8") as f:
        f.write(report)
    log_ok(f"Report written to {REPORT_FILE}")
    return True

# ─── Main Loop ──────────────────────────────────────────────────────────────
def main(dry_run=False):
    cfg = load_config()
    state = load_state()

    log("=" * 60)
    log(f"INNOVA AIR CONDITION — Overnight Orchestrator")
    log(f"Dry run: {dry_run}")
    log(f"Project: {ROOT}")
    log(f"Log: {LOG_PATH}")
    log("=" * 60)

    tasks = cfg["tasks"]
    completed_ids = set(state.get("completed", []))
    failed_ids = set(state.get("failed", []))
    blocked_ids = set(state.get("blocked", []))

    # Sort by priority
    pending = [t for t in tasks if t["id"] not in completed_ids and t["id"] not in blocked_ids]
    pending.sort(key=lambda x: x["priority"])

    for task in pending:
        if stop_requested():
            log("STOP FLAG detected — halting")
            break

        tid = task["id"]
        title = task["title"]
        agent = task.get("agent", "codex")
        ttype = task.get("type", "")

        log(f"\n{'='*50}")
        log(f"TASK {tid}: {title}")
        log(f"Agent: {agent} | Type: {ttype}")
        log(f"{'='*50}")

        # Bug retry check
        bug_key = tid
        attempts = state.get("bug_tracker", {}).get(bug_key, {}).get("attempts", 0)
        if attempts >= cfg.get("max_retries_per_bug", 3):
            log_err(f"Task {tid} exceeded max retries ({attempts}). BLOCKED.")
            blocked_ids.add(tid)
            if "blocked" not in state:
                state["blocked"] = []
            if tid not in state["blocked"]:
                state["blocked"].append(f"{tid}: {title}")
            save_state(state)
            continue

        state["current_task"] = tid
        save_state(state)

        success = False
        try:
            if dry_run:
                log(f"[DRY RUN] Would execute: {title}")
                log(f"[DRY RUN] Agent: {agent}")
                log(f"[DRY RUN] Prompt: {task.get('codex_prompt', 'N/A')[:100]}...")
                success = True
            elif agent == "system":
                success = exec_git_task(task, cfg, state)
                if ttype == "report":
                    success = exec_report_task(state, cfg)
            elif agent == "codex":
                images = []
                if ttype == "visual":
                    images = [
                        str(ROOT / cfg["reference_target"]),
                        str(ROOT / cfg["reference_current"])
                    ]
                prompt = task.get("codex_prompt", task["description"])
                success, output = run_codex(prompt, cfg, images=images if images else None)
                # Save output
                out_path = LOGS / f"{tid}-output.txt"
                with open(out_path, "w", encoding="utf-8") as f:
                    f.write(output)
            elif agent == "ollama":
                prompt = task.get("codex_prompt", task["description"])
                response = ask_ollama(prompt, cfg)
                log(f"Ollama response: {response[:200]}")
                success = bool(response)

        except KeyboardInterrupt:
            log("Interrupted by user")
            break
        except Exception as e:
            log_err(f"Task error: {traceback.format_exc()}")
            success = False

        if success:
            log_ok(f"Task {tid} COMPLETED")
            completed_ids.add(tid)
            if "completed" not in state:
                state["completed"] = []
            if tid not in state["completed"]:
                state["completed"].append(f"{tid}: {title}")
        else:
            log_err(f"Task {tid} FAILED")
            # Track attempts
            if "bug_tracker" not in state:
                state["bug_tracker"] = {}
            if bug_key not in state["bug_tracker"]:
                state["bug_tracker"][bug_key] = {"attempts": 0, "errors": []}
            state["bug_tracker"][bug_key]["attempts"] += 1
            state["bug_tracker"][bug_key]["last_error"] = f"Failed at {ts()}"

            if state["bug_tracker"][bug_key]["attempts"] < cfg.get("max_retries_per_bug", 3):
                log(f"Will retry (attempt {state['bug_tracker'][bug_key]['attempts']})")
            else:
                blocked_ids.add(tid)
                if "failed" not in state:
                    state["failed"] = []
                if f"{tid}: {title}" not in state["failed"]:
                    state["failed"].append(f"{tid}: {title}")

        state["current_task"] = None
        save_state(state)

        if dry_run:
            log("[DRY RUN] Checkpoint saved. Exiting after first task.")
            break

    # Final report
    if not dry_run:
        exec_report_task(state, cfg)

    log(f"\nOrchestrator finished. Completed: {len(completed_ids)} | Failed: {len(failed_ids)}")
    return 0

if __name__ == "__main__":
    dry = "--dry-run" in sys.argv or "-n" in sys.argv
    sys.exit(main(dry_run=dry))
