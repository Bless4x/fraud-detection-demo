# Fraud Detection, live

An interactive demo of a card fraud model you can test in real time. A visitor can:

1. **Watch a live transaction stream.** Card payments arrive one by one and are scored in the browser. Each one is approved or blocked, and running counters show frauds caught, frauds missed, false alarms, money lost and money saved compared with having no model.
2. **Move the blocking threshold.** A slider recalculates precision, recall, the number of payments blocked and the total cost over the whole test period. It shows why the usual 0.5 cut-off is a bad choice for this model: it blocks 2,939 customers.
3. **Inspect one transaction.** Pick a payment, change its amount or time of day, and see the score move along with the features that pushed it.
4. **Read the honest scorecard.** It gives the headline results with bootstrap ranges.

This is a learning project built on the public [Kaggle credit card fraud dataset](https://www.kaggle.com/datasets/mlg-ulb/creditcardfraud) (European cardholders, September 2013, amounts in euros). It is not a production system. The model comes from the companion project [fraud-detection](https://github.com/Bless4x/fraud-detection).

## Run it

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # static site in dist/
```

Add `?autoplay=1` to the address to start the stream as soon as the page opens.

There is no backend. Vercel (or any static host) can serve `dist/` as it is.

## Where the numbers come from

| What | Source |
|---|---|
| Model (scaler means and spreads, 31 coefficients, intercept, threshold 0.99999575, costs) | `models/fraud_logreg.json` from the fraud-detection project, copied unchanged to `public/data/model.json` |
| Stream and inspector transactions | `public/data/sample.json`: all 74 test-period frauds plus 2,000 genuine test-period payments drawn at random (numpy seed 42). The browser scores them with `src/model.js` |
| Threshold slider and charts | `public/data/curve.json`: every one of the 56,746 test-period payments scored at 201 thresholds (evenly spaced in log-odds, plus exactly 0.5 and the chosen threshold) with the project's cost model: missed fraud = amount, false alarm = EUR 10, caught fraud = EUR 2 |
| Scorecard and bootstrap ranges | `public/data/metrics.json`, an excerpt of the project's `reports/metrics.json` |

The sample stream deliberately over-represents fraud (3.6% of it is fraud). The real rate is 0.17% of the whole dataset and 0.13% of the test period. The page says this to the visitor.

## Rebuilding the data and checking it

You need Python with numpy, pandas and scikit-learn, the fraud-detection project and `creditcard.csv`:

```bash
python -I scripts/export_demo_data.py   # reads the fraud-detection project, writes public/data/
python -I scripts/check_parity.py       # browser code vs Python, on every exported row
```

The paths default to `C:/Users/USER/Projects/fintech/...`. To use other locations, set `FRAUD_REPO` and `FRAUD_DATA_FILE`. The export script checks its curve against `reports/metrics.json` at 0.5 and at the chosen threshold. It stops if they disagree.

Last parity run: 2,074 rows. The largest score difference was 5.6e-16 and the largest log-odds difference was 2.1e-14. Decisions matched exactly at the chosen threshold, both as `score >= threshold` and in log-odds. The row closest to the threshold sat 0.0048 log-odds away from it.

## Stack

Vite 5, React 18 and Recharts, in plain JavaScript.

Built by Blessed Masai.
