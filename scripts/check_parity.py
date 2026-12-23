"""Check that the browser code scores exactly like the Python project.

    python -I scripts/check_parity.py

Runs scripts/parity.mjs with node (it uses src/model.js, the code the website runs)
on every exported row and compares with the Python numbers saved in sample.json.
"""

from __future__ import annotations

import json
import math
import subprocess
import sys
from pathlib import Path

DEMO_DIR = Path(__file__).resolve().parent.parent


def main() -> int:
    sample = json.loads((DEMO_DIR / "public/data/sample.json").read_text(encoding="utf-8"))
    model = json.loads((DEMO_DIR / "public/data/model.json").read_text(encoding="utf-8"))
    cols = sample["columns"]
    i_row, i_logit, i_score = cols.index("row"), cols.index("py_logit"), cols.index("py_score")
    done = subprocess.run(["node", str(DEMO_DIR / "scripts" / "parity.mjs")], capture_output=True,
                          text=True, check=True, cwd=DEMO_DIR)
    js = json.loads(done.stdout)
    assert len(js) == len(sample["rows"]), "row count differs"

    t = model["threshold"]
    t_logit = math.log(t / (1 - t))
    max_score_diff = max_logit_diff = 0.0
    mismatched_prob = mismatched_logit = 0
    closest = math.inf
    for py, j in zip(sample["rows"], js):
        assert py[i_row] == j["row"]
        max_score_diff = max(max_score_diff, abs(py[i_score] - j["score"]))
        max_logit_diff = max(max_logit_diff, abs(py[i_logit] - j["logit"]))
        py_block = py[i_score] >= t
        mismatched_prob += py_block != j["blocked"]
        mismatched_logit += (py[i_logit] >= t_logit) != (j["logit"] >= t_logit)
        closest = min(closest, abs(py[i_logit] - t_logit))

    blocked = sum(py[i_score] >= t for py in sample["rows"])
    print(f"rows compared:                     {len(js):,}")
    print(f"max |score difference| (0-1 scale): {max_score_diff:.3e}")
    print(f"max |log-odds difference|:          {max_logit_diff:.3e}")
    print(f"closest row to the threshold (log-odds): {closest:.3e}")
    print(f"decisions at threshold {t}: {blocked} blocked in Python")
    print(f"  decision mismatches (score >= threshold):       {mismatched_prob}")
    print(f"  decision mismatches (log-odds >= its threshold): {mismatched_logit}")
    ok = mismatched_prob == 0 and mismatched_logit == 0 and max_logit_diff < 1e-9
    print("PARITY OK" if ok else "PARITY FAILED")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
