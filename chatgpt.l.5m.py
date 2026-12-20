#!/usr/bin/env python3
"""Read-only ChatGPT quota indicator for Argos (refresh every five minutes)."""
import json
import os
import select
import shutil
import signal
import subprocess
import time
from datetime import datetime
from pathlib import Path

# OpenAI logo from Simple Icons, rendered as transparent PNGs.
# See NOTICE for attribution and trademark information.
ICONS = {'green': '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', 'yellow': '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', 'orange': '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', 'red': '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', 'gray': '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'}

def query():
    # GUI sessions may not inherit the interactive shell's PATH.
    codex = shutil.which("codex")
    if not codex:
        for directory in (Path.home()/".local/bin", Path.home()/".npm-global/bin", Path.home()/".cargo/bin", Path("/usr/local/bin"), Path("/usr/bin")):
            candidate = directory/"codex"
            if candidate.is_file() and os.access(candidate, os.X_OK):
                codex = str(candidate)
                break
    if not codex:
        raise RuntimeError("Codex CLI not found")
    process = subprocess.Popen([codex, "app-server"], stdin=subprocess.PIPE,
                               stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                               start_new_session=True)
    deadline = time.monotonic() + 15
    buffer = b""
    def send(message):
        process.stdin.write(json.dumps(message).encode() + b"\n")
        process.stdin.flush()
    def response(ident):
        nonlocal buffer
        while True:
            while b"\n" in buffer:
                line, buffer = buffer.split(b"\n", 1)
                try:
                    msg = json.loads(line)
                except ValueError:
                    continue
                if isinstance(msg, dict) and msg.get("id") == ident:
                    if "error" in msg or "result" not in msg:
                        raise RuntimeError("Codex request failed")
                    return msg["result"]
            remaining = deadline - time.monotonic()
            if remaining <= 0 or not select.select([process.stdout], [], [], remaining)[0]:
                raise TimeoutError("Codex timeout")
            chunk = os.read(process.stdout.fileno(), 65536)
            if not chunk:
                raise RuntimeError("Codex disconnected")
            buffer += chunk
            if len(buffer) > 4_000_000:
                raise RuntimeError("Unexpected response size")
    try:
        send({"method":"initialize","id":0,"params":{"clientInfo":{"name":"argos-quota","version":"1.0"}}})
        response(0)
        send({"method":"initialized","params":{}})
        send({"method":"account/rateLimits/read","id":1})
        return response(1)
    finally:
        try:
            os.killpg(process.pid, signal.SIGTERM)
        except ProcessLookupError:
            pass
        try:
            process.wait(timeout=1)
        except subprocess.TimeoutExpired:
            try:
                os.killpg(process.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            process.wait()
        finally:
            process.stdin.close()
            process.stdout.close()

def parse(result):
    limits = (result.get("rateLimitsByLimitId") or {}).get("codex") or result.get("rateLimits")
    if not isinstance(limits, dict):
        raise ValueError("Rate limits unavailable")
    windows = {}
    for key in ("primary", "secondary"):
        w = limits.get(key)
        if not isinstance(w, dict):
            continue
        used = w.get("usedPercent")
        minutes = w.get("windowDurationMins")
        if type(used) is int and 0 <= used <= 100 and type(minutes) is int:
            windows[minutes] = (100 - used, w.get("resetsAt"))
    if not windows.keys() & {300, 10080}:
        raise ValueError("Expected usage windows unavailable")
    return (windows.get(300, (None, None)), windows.get(10080, (None, None)),
            (result.get("rateLimitResetCredits") or {}).get("availableCount"))

def color_for(remaining):
    if remaining >= 50:
        return "green"
    if remaining >= 25:
        return "yellow"
    if remaining >= 10:
        return "orange"
    return "red"

def reset_time(epoch):
    if type(epoch) not in (int, float):
        return "—"
    try:
        d, r = divmod(max(0, int(epoch - datetime.now().timestamp())), 86400)
        h, m = divmod(r // 60, 60)
        return f"{d}d {h}h {m}m" if d else f"{h}h {m}m"
    except (ValueError, OverflowError, OSError):
        return "—"

def panel(label, color):
    print(f"{label} | image={ICONS[color]} imageWidth=16 imageHeight=16 dropdown=false useMarkup=true")
    print("---")

def main():
    try:
        (short, short_reset), (long, long_reset), credits = parse(query())
    except (OSError, ValueError, KeyError, TypeError, AttributeError, RuntimeError) as exc:
        panel("5h —  7d —", "gray")
        print("Quota unavailable")
        print(f"Error: {type(exc).__name__}")
    else:
        available = [value for value in (short, long) if value is not None]
        short_label = short if short is not None else "—"
        long_label = long if long is not None else "—"
        panel(f"&#8203;<span foreground='#b0b0b0' size='small'>5h</span> {short_label} <span foreground='#b0b0b0' size='small'>7d</span> {long_label}", color_for(min(available)))
        print(f"5-hour reset: {reset_time(short_reset)}")
        print(f"Weekly reset: {reset_time(long_reset)}")
        if type(credits) is int:
            print(f"Free resets available: {credits}")
        print(f"Last update: {datetime.now().strftime('%H:%M')}")
    print("---")
    print("Refresh | refresh=true iconName=view-refresh-symbolic")

if __name__ == "__main__":
    main()
