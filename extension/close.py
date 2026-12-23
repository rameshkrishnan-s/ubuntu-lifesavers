"""Ask verified application leaders to exit. Never signal a process group."""
import json
import os
from pathlib import Path
import signal
import sys


def close(target):
    uid = os.getuid()
    pid = int(target["pid"])
    unit = target["unit"]
    if (pid <= 1 or "/" in unit or not unit.startswith(("app-", "snap."))
            or not unit.endswith((".scope", ".service"))):
        raise ValueError("Invalid app identity")
    expected = f"/user.slice/user-{uid}.slice/user@{uid}.service/app.slice/{unit}"
    proc = Path("/proc") / str(pid)
    # Pin the process before validating the identity captured at menu selection.
    fd = os.pidfd_open(pid)
    try:
        stat = (proc / "stat").read_bytes().rsplit(b") ", 1)[1].split()
        if (proc.stat().st_uid != uid or stat[19].decode() != target["start"]
                or (proc / "cgroup").read_text().strip() != "0::" + expected):
            raise ValueError("App identity changed")
        signal.pidfd_send_signal(fd, signal.SIGTERM)
    finally:
        os.close(fd)


if __name__ == "__main__":
    try:
        for target in json.loads(sys.argv[1]):
            close(target)
    except (OSError, ValueError, KeyError, IndexError):
        sys.exit(1)
