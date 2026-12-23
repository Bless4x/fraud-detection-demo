import React, { useEffect, useMemo, useRef } from 'react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine } from 'recharts';
import { eur, eur0, int, pct, fmtThreshold, logitOf } from './format.js';

// Chart ticks: thresholds a person can read, placed on the log-odds axis.
const TICKS = [1e-6, 0.01, 0.5, 0.99, 0.9999, 0.999999, 0.99999999, 1 - 1e-10, 1 - 1e-12];
const tickLabel = (p) => {
  if (p < 0.001) return '0.000001';
  if (p > 1 - 1e-9) return `1 − 1e-${Math.round(-Math.log10(1 - p))}`;
  return fmtThreshold(p);
};
const TICK_Z = TICKS.map(logitOf);
const zLabel = (z) => tickLabel(TICKS[TICK_Z.findIndex((t) => Math.abs(t - z) < 1e-6)] ?? 1 / (1 + Math.exp(-z)));

export default function ThresholdExplorer({ data, ti, setTi, announce }) {
  const { curve, chosenIndex, halfIndex, metrics } = data;
  const points = curve.points;
  const p = points[ti];
  const half = points[halfIndex];
  const chosen = points[chosenIndex];
  const totalFraud = p.tp + p.fn;
  const announceTimer = useRef();

  const chartData = useMemo(
    () =>
      points
        .filter((d) => d.logit != null)
        .map((d) => ({ z: d.logit, cost: d.total_cost_eur, precision: d.precision, recall: d.recall, blocked: d.blocked, threshold: d.threshold })),
    [points],
  );
  const zNow = p.logit ?? chartData[chartData.length - 1].z;
  const zMin = chartData[0].z;
  const zMax = chartData[chartData.length - 1].z;
  const ticks = TICK_Z.filter((z) => z >= zMin && z <= zMax);

  useEffect(() => {
    clearTimeout(announceTimer.current);
    announceTimer.current = setTimeout(
      () =>
        announce(
          `Threshold ${fmtThreshold(p.threshold)}: blocks ${int(p.blocked)} payments, catches ${p.tp} of ${totalFraud} frauds, ${int(p.fp)} false alarms, total cost ${eur0(p.total_cost_eur)}.`,
        ),
      400,
    );
    return () => clearTimeout(announceTimer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ti]);

  const markerPos = (i) => `${(i / (points.length - 1)) * 100}%`;
  const noModel = curve.no_model_cost_eur;
  const halfPolicy = metrics.test_policies.weighted_lr_threshold_0_5;

  return (
    <section id="threshold" className="card section" aria-labelledby="threshold-title">
      <div className="section-head">
        <p className="kicker">2 · Choose where to draw the line</p>
        <h2 id="threshold-title">The threshold slider</h2>
        <p>
          The model gives every payment a <strong>score</strong> from 0 to 1. The <strong>threshold</strong> is the cut-off:
          any payment scoring at or above it is blocked. Slide it and the numbers below are recalculated for{' '}
          <strong>all {int(p.blocked + p.tn + p.fn)} payments</strong> in the test period ({totalFraud} of them fraud).
        </p>
      </div>

      <div className="slider-block">
        <label htmlFor="threshold-slider" className="slider-label">
          Threshold: <strong className="mono">{fmtThreshold(p.threshold)}</strong>
          <span className="muted"> · moving right is stricter (blocks fewer payments)</span>
        </label>
        <input
          id="threshold-slider"
          type="range"
          min={0}
          max={points.length - 1}
          step={1}
          value={ti}
          onChange={(e) => setTi(Number(e.target.value))}
          aria-valuetext={`${fmtThreshold(p.threshold)}, blocks ${int(p.blocked)} payments`}
        />
        <div className="slider-markers" aria-hidden="true">
          <span className="marker marker-half" style={{ left: markerPos(halfIndex) }}>
            <span>▲</span>0.5
          </span>
          <span className="marker marker-chosen" style={{ left: markerPos(chosenIndex) }}>
            <span>▲</span>cost-based
          </span>
        </div>
        <div className="strip-buttons" role="group" aria-label="Jump to a threshold">
          <button type="button" className={`chip ${ti === halfIndex ? 'chip-on' : ''}`} aria-pressed={ti === halfIndex} onClick={() => setTi(halfIndex)}>
            Use 0.5 (the usual default)
          </button>
          <button type="button" className={`chip ${ti === chosenIndex ? 'chip-on' : ''}`} aria-pressed={ti === chosenIndex} onClick={() => setTi(chosenIndex)}>
            Use the cost-based threshold ({fmtThreshold(chosen.threshold)})
          </button>
        </div>
      </div>

      <div className="counters counters-4">
        <Stat label="Payments blocked" value={int(p.blocked)} sub={`${int(p.fp)} of them genuine (false alarms)`} />
        <Stat label="Frauds caught (recall)" value={`${p.tp} of ${totalFraud}`} sub={pct(p.recall)} />
        <Stat label="Blocks that were fraud (precision)" value={pct(p.precision)} sub={p.blocked ? `${p.tp} of ${int(p.blocked)} blocks` : 'nothing blocked'} />
        <Stat
          label="Total cost to the bank"
          value={eur(p.total_cost_eur)}
          sub={p.saved_vs_no_model_eur >= 0 ? `${eur(p.saved_vs_no_model_eur)} better than no model` : `${eur(-p.saved_vs_no_model_eur)} WORSE than no model`}
          tone={p.saved_vs_no_model_eur >= 0 ? 'good' : 'bad'}
        />
      </div>
      <p className="small muted">
        Cost = missed fraud ({eur(p.missed_fraud_eur)}) + false alarms at €10 each ({eur(p.false_alarm_cost_eur)}) + checks on
        caught fraud at €2 each ({eur(p.review_cost_eur)}). Approving everything would cost {eur(noModel)}.
      </p>

      <div className="charts">
        <figure className="chart">
          <figcaption>
            <strong>Total cost at each threshold</strong>
            <span className="muted small"> (log scale: each gridline is 10× the one below)</span>
          </figcaption>
          <div className="chart-box">
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={chartData} margin={{ top: 22, right: 16, bottom: 26, left: 8 }}>
                <CartesianGrid stroke="#e7e3da" vertical={false} />
                <XAxis dataKey="z" type="number" domain={[zMin, zMax]} ticks={ticks} tickFormatter={zLabel} tick={{ fontSize: 11 }} angle={-30} textAnchor="end" height={44} />
                <YAxis scale="log" domain={[1000, 1000000]} ticks={[1000, 10000, 100000, 1000000]} allowDataOverflow tickFormatter={(v) => eur0(v)} tick={{ fontSize: 11 }} width={78} />
                <Tooltip content={<CurveTip />} />
                <ReferenceLine x={0} stroke="#9a6b00" strokeDasharray="4 3" />
                <ReferenceLine x={chosen.logit} stroke="#1e6b3a" strokeDasharray="4 3" />
                <ReferenceLine y={noModel} stroke="#8a8a86" strokeDasharray="2 4" label={{ value: 'no model', position: 'insideBottomLeft', fontSize: 11, fill: '#5c5b57' }} />
                <ReferenceLine x={zNow} stroke="#0e0e0e" strokeWidth={2} />
                <Line type="stepAfter" dataKey="cost" name="Total cost" stroke="#b8902f" strokeWidth={2.5} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </figure>
        <figure className="chart">
          <figcaption>
            <strong>Precision and recall at each threshold</strong>
            <span className="key">
              <span><i className="key-line key-recall" aria-hidden="true" /> Recall (frauds caught, solid blue)</span>
              <span><i className="key-line key-precision" aria-hidden="true" /> Precision (blocks that were fraud, dashed gold)</span>
            </span>
          </figcaption>
          <div className="chart-box">
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={chartData} margin={{ top: 22, right: 16, bottom: 26, left: 8 }}>
                <CartesianGrid stroke="#e7e3da" vertical={false} />
                <XAxis dataKey="z" type="number" domain={[zMin, zMax]} ticks={ticks} tickFormatter={zLabel} tick={{ fontSize: 11 }} angle={-30} textAnchor="end" height={44} />
                <YAxis domain={[0, 1]} tickFormatter={(v) => `${Math.round(v * 100)}%`} tick={{ fontSize: 11 }} width={44} />
                <Tooltip content={<CurveTip />} />
                <ReferenceLine x={0} stroke="#9a6b00" strokeDasharray="4 3" />
                <ReferenceLine x={chosen.logit} stroke="#1e6b3a" strokeDasharray="4 3" />
                <ReferenceLine x={zNow} stroke="#0e0e0e" strokeWidth={2} />
                <Line type="stepAfter" dataKey="recall" name="Recall (frauds caught)" stroke="#1d4e89" strokeWidth={2.5} dot={false} isAnimationActive={false} />
                <Line type="stepAfter" dataKey="precision" name="Precision (blocks that were fraud)" stroke="#b8902f" strokeWidth={2.5} strokeDasharray="6 3" dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </figure>
      </div>
      <p className="small muted">
        Vertical lines: <strong>solid black</strong> = your current threshold, <span className="key-text-gold">dashed brown</span> = 0.5,{' '}
        <span className="key-text-green">dashed green</span> = the cost-based threshold. The thresholds are spaced so that the
        region very close to 1, where this model makes its decisions, gets as much room as the rest.
      </p>

      <div className="callout">
        <h3>Why 0.5 is a bad choice here</h3>
        <p>
          0.5 is the textbook default. For this model it blocks <strong>{int(half.blocked)}</strong> customers to catch{' '}
          {half.tp} of {totalFraud} frauds, so {int(half.fp)} of those blocks are good customers stuck at the till. At €10 per
          false alarm the bank pays <strong>{eur(half.total_cost_eur)}</strong>, which is{' '}
          <strong>{eur(half.total_cost_eur - noModel)} more than having no model at all</strong>.
        </p>
        <p>
          The model was trained to treat each fraud as if it were worth about {Math.round(metrics.chosen_model.fraud_weight_ratio)}{' '}
          genuine payments, because fraud is so rare. That pushes every score up, so the useful cut-off sits very close to 1. The
          cost-based threshold, <span className="mono">{fmtThreshold(chosen.threshold)}</span>, was picked on an earlier
          (validation) period by trying every possible cut-off and keeping the cheapest. On this test period it blocks{' '}
          {chosen.blocked} payments, catches {chosen.tp} frauds with {chosen.fp} false alarms, and costs {eur(chosen.total_cost_eur)}.
        </p>
        <p className="small muted">
          Check: the 0.5 figures match the project report ({int(halfPolicy.flagged)} blocked, {halfPolicy.tp} caught).
        </p>
      </div>
    </section>
  );
}

function Stat({ label, value, sub, tone }) {
  return (
    <div className={`counter ${tone ? `counter-${tone}` : ''}`}>
      <span className="counter-label">{label}</span>
      <span className="counter-value">{value}</span>
      {sub && <span className="counter-sub">{sub}</span>}
    </div>
  );
}

function CurveTip({ active, payload }) {
  if (!active || !payload || !payload.length) return null;
  const d = payload[0].payload;
  return (
    <div className="tip">
      <div>
        Threshold <span className="mono">{fmtThreshold(d.threshold)}</span>
      </div>
      <div>Blocked: {int(d.blocked)}</div>
      <div>Cost: {eur(d.cost)}</div>
      <div>
        Precision {pct(d.precision)} · Recall {pct(d.recall)}
      </div>
    </div>
  );
}
