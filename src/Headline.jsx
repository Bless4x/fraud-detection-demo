import React from 'react';
import { eur, eur0, int, pct } from './format.js';

export default function Headline({ data }) {
  const m = data.metrics;
  const best = m.test_policies.weighted_lr_cost_threshold;
  const none = m.test_policies.no_model_approve_all;
  const half = m.test_policies.weighted_lr_threshold_0_5;
  const b = m.test_uncertainty_bootstrap;
  const r = m.test_ranking;
  const test = m.split_parts.find((x) => x.name === 'test');
  const range = (lo, hi, f) => `${f(lo)} to ${f(hi)}`;

  return (
    <section id="results" className="card section" aria-labelledby="results-title">
      <div className="section-head">
        <p className="kicker">4 · The honest scorecard</p>
        <h2 id="results-title">Results on the test period</h2>
        <p>
          The test period is the newest 20% of the data: {int(test.rows)} payments, {test.fraud_rows} of them fraud. The model
          and its threshold were chosen without ever looking at it. Numbers are copied from the project&apos;s{' '}
          <span className="mono">reports/metrics.json</span>.
        </p>
      </div>

      <div className="counters counters-4">
        <Card label="Frauds caught (recall)" value={`${best.tp} of ${best.tp + best.fn}`} sub={`${pct(best.recall)} · likely range ${range(b.recall[0], b.recall[1], (v) => pct(v, 0))}`} />
        <Card label="Blocks that were fraud (precision)" value={pct(best.precision, 0)} sub={`${best.tp} of ${best.flagged} blocks · likely range ${range(b.precision[0], b.precision[1], (v) => pct(v, 0))}`} />
        <Card label="Money saved vs no model" value={eur(best.saved_vs_no_model_eur)} sub={`${pct(best.saved_vs_no_model_share, 0)} of ${eur(none.total_cost_eur)} · likely range ${range(b.saved_vs_no_model_eur[0], b.saved_vs_no_model_eur[1], eur0)}`} />
        <Card label="Ranking quality (PR-AUC)" value={r.weighted_lr_average_precision.toFixed(3)} sub={`1 = perfect; random guessing scores about ${r.fraud_rate_test.toFixed(4)} · likely range ${range(b.average_precision[0], b.average_precision[1], (v) => v.toFixed(2))}`} />
      </div>

      <div className="two-col">
        <div>
          <h3>Why the ranges are wide</h3>
          <p>
            Only {best.tp + best.fn} frauds sit in the test period, so one or two frauds more or less change every number. The
            &ldquo;likely range&rdquo; comes from a <em>bootstrap</em>: re-draw the test period at random {int(b.resamples_used)} times
            (some payments picked twice, some not at all), recompute each result, and keep the middle {Math.round(b.level * 100)}%.
            The savings could honestly be anywhere from about {eur0(b.saved_vs_no_model_eur[0])} to {eur0(b.saved_vs_no_model_eur[1])}.
          </p>
        </div>
        <div>
          <h3>The accuracy trap</h3>
          <p>
            A &ldquo;model&rdquo; that approves every payment is <strong>{pct(none.accuracy, 2)} accurate</strong> and catches{' '}
            <strong>0 frauds</strong>, losing {eur(none.missed_fraud_eur)}. The same fraud model with the 0.5 cut-off is less
            accurate ({pct(half.accuracy, 2)}) yet catches {half.tp}. Accuracy rewards doing nothing, so this project judges
            models by precision, recall and money instead.
          </p>
        </div>
      </div>
      <p className="small muted">
        A more complex model (gradient boosting) was also tried. Its ranking quality was about the same (PR-AUC{' '}
        {m.comparison_gradient_boosting.test_average_precision.toFixed(3)} against {r.weighted_lr_average_precision.toFixed(3)}, a gap
        well inside the likely range above), but it cost more at its own best threshold (
        {eur(m.comparison_gradient_boosting.test_at_threshold.total_cost_eur)} against {eur(best.total_cost_eur)}), mainly because the
        frauds it missed added up to more money ({eur(m.comparison_gradient_boosting.test_at_threshold.missed_fraud_eur)} against{' '}
        {eur(best.missed_fraud_eur)}).
      </p>
    </section>
  );
}

function Card({ label, value, sub }) {
  return (
    <div className="counter">
      <span className="counter-label">{label}</span>
      <span className="counter-value">{value}</span>
      <span className="counter-sub">{sub}</span>
    </div>
  );
}
