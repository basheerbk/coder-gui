"""Turn the useful part of a failed step's log into GitHub annotations, which can be read without
signing in (the full log cannot).  Usage: show_failure.py LOG REGEX [LINES_AFTER_A_MATCH]"""
import re
import sys

LIMIT = 3500


def note(title, lines):
    text = "\n".join(line[:300] for line in lines)[:LIMIT]
    print("::error title=%s::%s" % (title, text.replace("%", "%25").replace("\r", "").replace("\n", "%0A")))


log, pattern = sys.argv[1], re.compile(sys.argv[2])
after = int(sys.argv[3]) if len(sys.argv) > 3 else 0
with open(log, encoding="utf-8", errors="replace") as f:
    lines = re.sub(r"\x1b\[[0-9;]*m", "", f.read()).splitlines()

picked, until = [], -1
for i, line in enumerate(lines):
    if pattern.search(line):
        until = i + after
    if i <= until:
        picked.append(line)
size = max(1, LIMIT // 70)
for part in range(0, min(len(picked), size * 4), size):
    note("First errors", picked[part:part + size])
note("End of the log", lines[-30:])
