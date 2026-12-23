"""Export the data the browser demo needs, using the fraud-detection project's own code.

    python -I scripts/export_demo_data.py

Reads (never writes) the fraud-detection project and the Kaggle file, then writes:
  public/data/model.json   the trained model, copied as is (scaler, coefficients, intercept, threshold)
  public/data/sample.json  test-period transactions: every fraud plus a fixed random sample of genuine ones
  public/data/curve.json   results on the FULL test period at ~200 thresholds
  public/data/metrics.json headline numbers copied from reports/metrics.json
"""

from __future__ import annotations

import json
import math
import os
import sys
from pathlib import Path

import numpy as np

DEMO_DIR = Path(__file__).resolve().parent.parent
REPO = Path(os.environ.get("FRAUD_REPO", r"C:/Users/USER/Projects/fintech/fraud-detection"))
DATA_FILE = Path(os.environ.get("FRAUD_DATA_FILE", r"C:/Users/USER/Projects/fintech/data/creditcardfraud/creditcard.csv"))
OUT = DEMO_DIR / "public" / "data"
N_GENUINE = 2000
SEED = 42

sys.path.insert(0, str(REPO))
from fraud import config  # noqa: E402
from fraud.config import CostModel  # noqa: E402
from fraud.data import drop_exact_duplicates, load_transactions, time_split  # noqa: E402
from fraud.metrics import summarise, undo_class_weight  # noqa: E402
from fraud.model import FraudModel  # noqa: E402


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    model_path = REPO / "models" / "fraud_logreg.json"
    model = FraudModel.load(model_path)
    costs = CostModel(**model.costs)
    repo_metrics = json.loads((REPO / "reports" / "metrics.json").read_text(encoding="utf-8"))

    df = drop_exact_duplicates(load_transactions(DATA_FILE))
    test = time_split(df).test
    y = test["Class"].to_numpy().astype(bool)
    amount = test["Amount"].to_numpy(dtype=float)
    logit = model.linear_score(test)
    score = model.score(test)
    print(f"test rows {len(test):,}, frauds {int(y.sum())}")

    # ---- sample stream -----------------------------------------------------
    rng = np.random.default_rng(SEED)
    fraud_idx = np.flatnonzero(y)
    genuine_idx = rng.choice(np.flatnonzero(~y), size=N_GENUINE, replace=False)
    chosen = np.sort(np.concatenate([fraud_idx, genuine_idx]))  # chronological order
    est = undo_class_weight(score, model.fraud_weight)
    cols = ["row", "Time", "Amount", "Class"] + config.V_COLUMNS + ["py_logit", "py_score", "py_est_prob"]
    rows = []
    for i in chosen:
        r = test.iloc[i]
        rows.append([int(i), float(r["Time"]), float(r["Amount"]), int(r["Class"])]
                    + [float(r[c]) for c in config.V_COLUMNS]
                    + [float(logit[i]), float(score[i]), float(est[i])])
    sample = {
        "description": "Test-period transactions (newest 20% by time): all frauds plus a fixed random "
                       f"sample of {N_GENUINE} genuine ones (numpy seed {SEED}). Row = position in the test period.",
        "test_rows": int(len(test)),
        "test_frauds": int(y.sum()),
        "columns": cols,
        "rows": rows,
    }
    (OUT / "sample.json").write_text(json.dumps(sample, separators=(",", ":")), encoding="utf-8")
    print(f"sample: {len(rows)} rows ({len(fraud_idx)} frauds)")

    # ---- threshold curve on the full test period ---------------------------
    # Evenly spaced in log-odds, which is the same as log-spaced near 0 and near 1.
    lo, hi = float(np.min(logit)), float(np.max(logit))
    grid_z = list(np.linspace(lo, min(hi, 36.0), 200))
    t_chosen = float(model.threshold)
    special = [0.5, t_chosen]
    thresholds = sorted(set([1.0 / (1.0 + math.exp(-z)) for z in grid_z] + special))
    curve = []
    no_model_cost = float(amount[y].sum())
    for t in thresholds:
        s = summarise(y, score >= t, amount, costs)
        curve.append({
            "threshold": t,
            "logit": math.log(t / (1 - t)) if t < 1 else None,
            "blocked": s["flagged"], "tp": s["tp"], "fp": s["fp"], "fn": s["fn"], "tn": s["tn"],
            "precision": s["precision"], "recall": s["recall"],
            "total_cost_eur": round(s["total_cost_eur"], 2),
            "missed_fraud_eur": round(s["missed_fraud_eur"], 2),
            "false_alarm_cost_eur": round(s["false_alarm_cost_eur"], 2),
            "review_cost_eur": round(s["review_cost_eur"], 2),
            "saved_vs_no_model_eur": round(no_model_cost - s["total_cost_eur"], 2),
        })
    for t, key in ((0.5, "weighted_lr_threshold_0_5"), (t_chosen, "weighted_lr_cost_threshold")):
        row = next(c for c in curve if c["threshold"] == t)
        ref = repo_metrics["test_policies"][key]
        assert (row["tp"], row["fp"], row["blocked"]) == (ref["tp"], ref["fp"], ref["flagged"]), (row, ref)
        assert abs(row["total_cost_eur"] - ref["total_cost_eur"]) < 0.01
    (OUT / "curve.json").write_text(json.dumps({
        "description": f"Every test-period transaction ({len(test):,}) scored by the model; block when score >= threshold.",
        "no_model_cost_eur": round(no_model_cost, 2),
        "chosen_threshold": t_chosen,
        "points": curve,
    }, separators=(",", ":")), encoding="utf-8")
    print(f"curve: {len(curve)} thresholds, checks against reports/metrics.json passed")

    # ---- model and headline metrics ---------------------------------------
    (OUT / "model.json").write_text(model_path.read_text(encoding="utf-8"), encoding="utf-8")
    m = repo_metrics
    headline = {
        "data_checks_raw": {k: m["data_checks_raw"][k] for k in ("rows", "fraud_rows", "fraud_rate")},
        "data_checks_after_dedup": {k: m["data_checks_after_dedup"][k] for k in ("rows", "fraud_rows", "fraud_rate")},
        "split_parts": m["split"]["parts"],
        "chosen_model": m["chosen_model"],
        "test_policies": m["test_policies"],
        "test_ranking": m["test_ranking"],
        "test_uncertainty_bootstrap": m["test_uncertainty_bootstrap"],
        "comparison_gradient_boosting": m["comparison_gradient_boosting"],
        "cost_model": m["cost_model"],
    }
    (OUT / "metrics.json").write_text(json.dumps(headline, indent=1), encoding="utf-8")
    print("wrote", ", ".join(p.name for p in sorted(OUT.iterdir())))


if __name__ == "__main__":
    main()
