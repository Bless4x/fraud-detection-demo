import React, { useEffect, useMemo, useRef, useState } from 'react';
import { eur, int, pct, fmtScore, fmtThreshold, fmtTime } from './format.js';

const SPEEDS = [
  { value: 1, label: '1 per second' },
  { value: 4, label: '4 per second' },
  { value: 15, label: '15 per second' },
  { value: 60, label: '60 per second' },
];

export function outcomeOf(isFraud, blocked) {
  if (isFraud && blocked) return { key: 'caught', label: 'Fraud caught', icon: '✓' };
  if (isFraud) return { key: 'missed', label: 'Fraud missed', icon: '!' };
  if (blocked) return { key: 'false', label: 'False alarm', icon: '×' };
  return { key: 'ok', label: 'Good customer approved', icon: '✓' };
}

function tally(txs, seen, threshold, costs) {
  const t = { seen, tp: 0, fn: 0, fp: 0, tn: 0, missedEur: 0, fraudEur: 0 };
  for (let i = 0; i < seen; i += 1) {
    const x = txs[i];
    const blocked = x.score >= threshold;
    if (x.Class === 1) {
      t.fraudEur += x.Amount;
      if (blocked) t.tp += 1;
      else {
        t.fn += 1;
        t.missedEur += x.Amount;
      }
    } else if (blocked) t.fp += 1;
    else t.tn += 1;
  }
  t.alarmEur = t.fp * costs.false_positive_cost;
  t.reviewEur = t.tp * costs.true_positive_cost;
  t.modelCost = t.missedEur + t.alarmEur + t.reviewEur;
  t.saved = t.fraudEur - t.modelCost;
  return t;
}

export default function Stream({ data, point, ti, setTi, announce }) {
  const { txs, model, chosenIndex, halfIndex, curve } = data;
  const threshold = point.threshold;
  const [seen, setSeen] = useState(0);
  // ?autoplay=1 in the address starts the stream straight away (handy for links).
  const autoplay = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('autoplay') === '1';
  const [playing, setPlaying] = useState(autoplay);
  const [speed, setSpeed] = useState(autoplay ? 60 : 4);
  const seenRef = useRef(0);
  seenRef.current = seen;
  const total = txs.length;
  const fraudCount = useMemo(() => txs.filter((x) => x.Class === 1).length, [txs]);

  const describe = (x) => {
    const blocked = x.score >= threshold;
    const o = outcomeOf(x.Class === 1, blocked);
    return `${eur(x.Amount)} payment, score ${fmtScore(x.score)}, ${blocked ? 'blocked' : 'approved'}. ${o.label}.`;
  };

  useEffect(() => {
    if (!playing) return undefined;
    // Fast speeds add a few payments per tick (every 50 ms) so the rate stays exact: 60/s = 3 every 50 ms.
    const interval = speed > 20 ? 50 : 1000 / speed;
    const perTick = Math.max(1, Math.round((speed * interval) / 1000));
    const id = setInterval(() => {
      const next = Math.min(total, seenRef.current + perTick);
      setSeen(next);
      if (speed <= 1 && next > 0) announce(describe(txs[next - 1]));
      if (next >= total) {
        setPlaying(false);
        announce('Stream finished. All sample transactions have been scored.');
      }
    }, interval);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, speed, total, threshold]);

  const stats = useMemo(() => tally(txs, seen, threshold, model.costs), [txs, seen, threshold, model.costs]);
  const recent = useMemo(() => txs.slice(Math.max(0, seen - 8), seen).reverse(), [txs, seen]);

  const togglePlay = () => {
    if (playing) {
      setPlaying(false);
      announce(`Paused after ${int(seen)} payments. Frauds caught ${stats.tp}, missed ${stats.fn}, false alarms ${stats.fp}.`);
    } else {
      if (seen >= total) setSeen(0);
      setPlaying(true);
      announce('Stream playing.');
    }
  };
  const step = () => {
    if (seen >= total) return;
    setPlaying(false);
    setSeen(seen + 1);
    announce(describe(txs[seen]));
  };
  const nextFraud = () => {
    setPlaying(false);
    let i = seen;
    while (i < total && txs[i].Class !== 1) i += 1;
    if (i >= total) {
      announce('No more frauds in the sample.');
      return;
    }
    setSeen(i + 1);
    announce(`Jumped ahead ${int(i + 1 - seen)} payments to the next fraud. ${describe(txs[i])}`);
  };
  const reset = () => {
    setPlaying(false);
    setSeen(0);
    announce('Stream reset.');
  };

  return (
    <section id="stream" className="card section" aria-labelledby="stream-title">
      <div className="section-head">
        <p className="kicker">1 · Test it in real time</p>
        <h2 id="stream-title">Live transaction stream</h2>
        <p>
          Press <strong>Play</strong>. Card payments from the model&apos;s test period arrive one by one. Each is scored the
          moment it arrives and is either <strong>approved</strong> or <strong>blocked</strong>. The model never saw these
          payments while it was learning.
        </p>
        <p className="note">
          <strong>Heads up:</strong> to keep things interesting, this stream contains all {fraudCount} frauds from the test
          period mixed with {int(total - fraudCount)} randomly chosen genuine payments, so about{' '}
          {pct(fraudCount / total)} of it is fraud. In real life fraud is much rarer: <strong>0.17%</strong> of the whole
          dataset, or about 1 payment in 580.
        </p>
      </div>

      <div className="stream-controls">
        <button type="button" className="btn btn-primary" onClick={togglePlay} aria-pressed={playing}>
          {playing ? '❚❚ Pause' : seen >= total ? '↺ Play again' : '▶ Play'}
        </button>
        <button type="button" className="btn btn-outline" onClick={step} disabled={seen >= total}>
          Next payment
        </button>
        <button type="button" className="btn btn-outline" onClick={nextFraud} disabled={seen >= total}>
          Skip to next fraud
        </button>
        <button type="button" className="btn btn-ghost" onClick={reset} disabled={seen === 0}>
          Reset
        </button>
        <label className="inline-field">
          <span>Speed</span>
          <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
            {SPEEDS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="threshold-strip">
        <span>
          Blocking rule: block if the score is at least <strong className="mono">{fmtThreshold(threshold)}</strong>
          {ti === chosenIndex ? ' (the cost-based threshold)' : ti === halfIndex ? ' (the usual 0.5 default)' : ' (your own choice)'}
        </span>
        <span className="strip-buttons" role="group" aria-label="Quick threshold choice">
          <button type="button" className={`chip ${ti === chosenIndex ? 'chip-on' : ''}`} aria-pressed={ti === chosenIndex} onClick={() => setTi(chosenIndex)}>
            Cost-based
          </button>
          <button type="button" className={`chip ${ti === halfIndex ? 'chip-on' : ''}`} aria-pressed={ti === halfIndex} onClick={() => setTi(halfIndex)}>
            0.5 default
          </button>
          <a className="chip" href="#threshold">
            Fine-tune ↓
          </a>
        </span>
      </div>

      <div className="progress" aria-hidden="true">
        <div className="progress-bar" style={{ width: `${(seen / total) * 100}%` }} />
      </div>
      <p className="small muted progress-label">
        {int(seen)} of {int(total)} sample payments scored
        {seen > 0 ? ` · latest at ${fmtTime(txs[seen - 1].Time)} (time since the dataset starts)` : ''}
      </p>

      <div className="counters">
        <Counter label="Payments seen" value={int(stats.seen)} />
        <Counter label="Frauds caught" value={int(stats.tp)} sub={`of ${int(stats.tp + stats.fn)} so far`} tone="good" />
        <Counter label="Frauds missed" value={int(stats.fn)} sub={eur(stats.missedEur) + ' lost'} tone="bad" />
        <Counter label="False alarms" value={int(stats.fp)} sub="good customers blocked" tone="warn" />
        <Counter
          label="Money lost"
          value={eur(stats.modelCost)}
          sub={`missed fraud + ${int(stats.fp)} × €${model.costs.false_positive_cost} alarms + ${int(stats.tp)} × €${model.costs.true_positive_cost} checks`}
        />
        <Counter
          label="Saved vs no model"
          value={eur(stats.saved)}
          sub={`with no model all ${eur(stats.fraudEur)} of fraud is lost`}
          tone={stats.saved >= 0 ? 'good' : 'bad'}
        />
      </div>
      <p className="small muted">
        Counters cover the payments seen so far and are recalculated instantly if you change the threshold. The full-period
        results are in section 2.
      </p>

      <div className="feed-wrap">
        <table className="feed">
          <caption className="sr-only">Most recent payments, newest first</caption>
          <thead>
            <tr>
              <th scope="col">When</th>
              <th scope="col" className="num">Amount</th>
              <th scope="col" className="num">Model score</th>
              <th scope="col">Decision</th>
              <th scope="col">Really was</th>
              <th scope="col">Result</th>
            </tr>
          </thead>
          <tbody>
            {recent.length === 0 && (
              <tr>
                <td colSpan={6} className="empty">
                  Press Play or Next payment to start the stream.
                </td>
              </tr>
            )}
            {recent.map((x, i) => {
              const blocked = x.score >= threshold;
              const o = outcomeOf(x.Class === 1, blocked);
              return (
                <tr key={x.row} className={i === 0 ? 'fresh' : ''}>
                  <td data-label="When">{fmtTime(x.Time)}</td>
                  <td data-label="Amount" className="num">{eur(x.Amount)}</td>
                  <td data-label="Model score" className="num mono">{fmtScore(x.score)}</td>
                  <td data-label="Decision">
                    <span className={`badge ${blocked ? 'badge-block' : 'badge-approve'}`}>{blocked ? 'Block' : 'Approve'}</span>
                  </td>
                  <td data-label="Really was">{x.Class === 1 ? 'Fraud' : 'Genuine'}</td>
                  <td data-label="Result">
                    <span className={`outcome outcome-${o.key}`}>
                      <span aria-hidden="true">{o.icon}</span> {o.label}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Counter({ label, value, sub, tone }) {
  return (
    <div className={`counter ${tone ? `counter-${tone}` : ''}`}>
      <span className="counter-label">{label}</span>
      <span className="counter-value">{value}</span>
      {sub && <span className="counter-sub">{sub}</span>}
    </div>
  );
}
