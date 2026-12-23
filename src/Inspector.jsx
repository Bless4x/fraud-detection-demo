import React, { useEffect, useMemo, useRef, useState } from 'react';
import { contributions, logit, sigmoid, estimatedProbability } from './model.js';
import { eur, chance, fmtScore, fmtThreshold, fmtTime, logitOf } from './format.js';
import { outcomeOf } from './Stream.jsx';

const NICE = {
  log_amount: 'Amount (log)',
  hour_sin: 'Time of day (a)',
  hour_cos: 'Time of day (b)',
};
const niceName = (n) => NICE[n] || n;
const TOP = 8;

export default function Inspector({ data, point, announce }) {
  const { txs, model } = data;
  const threshold = point.threshold;
  const [filter, setFilter] = useState('fraud');
  const list = useMemo(() => txs.filter((x) => (filter === 'all' ? true : filter === 'fraud' ? x.Class === 1 : x.Class === 0)), [txs, filter]);
  const [rowId, setRowId] = useState(() => txs.find((x) => x.Class === 1).row);
  const base = txs.find((x) => x.row === rowId) || list[0];
  const baseHour = (base.Time % 86400) / 3600;
  const [amount, setAmount] = useState(base.Amount);
  const [hour, setHour] = useState(baseHour);
  const announceTimer = useRef();

  // Reset the editable fields when another transaction is picked.
  useEffect(() => {
    setAmount(base.Amount);
    setHour((base.Time % 86400) / 3600);
  }, [base.row]); // eslint-disable-line react-hooks/exhaustive-deps

  // The box accepts typing freely; the model only ever sees a valid amount between €0 and €30,000.
  const MAX_AMOUNT = 30000;
  const amountValid = Number.isFinite(amount) && amount >= 0 && amount <= MAX_AMOUNT;
  const safeAmount = Number.isFinite(amount) ? Math.min(MAX_AMOUNT, Math.max(0, amount)) : 0;
  const dayStart = base.Time - (base.Time % 86400);
  const edited = { ...base, Amount: safeAmount, Time: dayStart + hour * 3600 };
  const z = logit(model, edited);
  const s = sigmoid(z);
  const est = estimatedProbability(model, s);
  const blocked = s >= threshold;
  const zThreshold = logitOf(threshold);
  const changed = safeAmount !== base.Amount || Math.abs(hour - baseHour) > 1e-9;

  const parts = contributions(model, edited).sort((a, b) => Math.abs(b.push) - Math.abs(a.push));
  const top = parts.slice(0, TOP);
  const rest = parts.slice(TOP).reduce((acc, c) => acc + c.push, 0);
  const maxAbs = Math.max(...top.map((c) => Math.abs(c.push)), Math.abs(rest), 0.5);

  useEffect(() => {
    clearTimeout(announceTimer.current);
    announceTimer.current = setTimeout(
      () => announce(`Score ${fmtScore(s)}, ${blocked ? 'blocked' : 'approved'} at the current threshold.`),
      500,
    );
    return () => clearTimeout(announceTimer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, blocked]);

  const pick = (kind) => {
    const pool = txs.filter((x) => (kind === 'fraud' ? x.Class === 1 : x.Class === 0));
    const next = pool[Math.floor(Math.random() * pool.length)];
    setFilter(kind);
    setRowId(next.row);
  };

  const amountIdx = model.features.indexOf('log_amount');
  const amountCoef = model.coefficients[amountIdx];
  const amountJump = ((Math.log1p(1000) - Math.log1p(10)) / model.scale[amountIdx]) * amountCoef;
  const o = outcomeOf(base.Class === 1, blocked);
  const hh = Math.floor(hour);
  const mm = Math.floor((hour - hh) * 60 + 1e-9);

  return (
    <section id="inspect" className="card section" aria-labelledby="inspect-title">
      <div className="section-head">
        <p className="kicker">3 · Look inside one decision</p>
        <h2 id="inspect-title">Inspect a transaction</h2>
        <p>
          Pick any payment from the stream, then change its amount or time of day and watch the score move. The bars show which
          inputs pushed this payment towards &ldquo;fraud&rdquo; and which pushed it towards &ldquo;genuine&rdquo;.
        </p>
      </div>

      <div className="inspect-grid">
        <div className="inspect-controls">
          <fieldset className="field-group">
            <legend>Choose a payment</legend>
            <label className="field">
              <span>Show</span>
              <select
                value={filter}
                onChange={(e) => {
                  const f = e.target.value;
                  setFilter(f);
                  const first = txs.find((x) => (f === 'all' ? true : f === 'fraud' ? x.Class === 1 : x.Class === 0));
                  if (f !== 'all' && base.Class !== (f === 'fraud' ? 1 : 0)) setRowId(first.row);
                }}
              >
                <option value="fraud">Frauds only ({txs.filter((x) => x.Class === 1).length})</option>
                <option value="genuine">Genuine only ({txs.filter((x) => x.Class === 0).length})</option>
                <option value="all">All ({txs.length})</option>
              </select>
            </label>
            <label className="field">
              <span>Payment</span>
              <select value={base.row} onChange={(e) => setRowId(Number(e.target.value))}>
                {list.map((x) => (
                  <option key={x.row} value={x.row}>
                    #{x.row} · {fmtTime(x.Time)} · {eur(x.Amount)} · {x.Class === 1 ? 'fraud' : 'genuine'}
                  </option>
                ))}
              </select>
            </label>
            <div className="strip-buttons">
              <button type="button" className="chip" onClick={() => pick('fraud')}>
                Random fraud
              </button>
              <button type="button" className="chip" onClick={() => pick('genuine')}>
                Random genuine
              </button>
            </div>
          </fieldset>

          <fieldset className="field-group">
            <legend>Change it</legend>
            <label className="field">
              <span>Amount (EUR)</span>
              <input
                type="number"
                min={0}
                max={30000}
                step={0.01}
                inputMode="decimal"
                value={Number.isFinite(amount) ? amount : ''}
                onChange={(e) => setAmount(e.target.value === '' ? NaN : Number(e.target.value))}
                aria-invalid={!amountValid}
                aria-describedby="amount-hint"
              />
            </label>
            <p id="amount-hint" className={`small ${amountValid ? 'muted' : 'field-error'}`}>
              {amountValid
                ? 'Any amount from €0 to €30,000.'
                : `Please enter an amount from €0 to €30,000. Scoring with ${eur(safeAmount)} for now.`}
            </p>
            <label className="field">
              <span className="sr-only">Amount slider</span>
              <input type="range" min={0} max={2500} step={1} value={Math.min(2500, safeAmount)} onChange={(e) => setAmount(Number(e.target.value))} aria-valuetext={eur(safeAmount)} />
            </label>
            <label className="field">
              <span>
                Time of day: <strong className="mono">{String(hh).padStart(2, '0')}:{String(mm % 60).padStart(2, '0')}</strong>
              </span>
              <input type="range" min={0} max={1439 / 60} step={1 / 60} value={Math.min(hour, 1439 / 60)} onChange={(e) => setHour(Number(e.target.value))} aria-valuetext={`${hh} hours ${mm % 60} minutes`} />
            </label>
            <p className="small muted">
              Hour 00:00 is the time of day of the very first payment in the dataset; the real clock time was not published.
            </p>
            <button type="button" className="btn btn-ghost" onClick={() => { setAmount(base.Amount); setHour(baseHour); }} disabled={!changed}>
              Reset to the original payment
            </button>
          </fieldset>
        </div>

        <div className="inspect-result">
          <div className="verdict">
            <div>
              <span className="counter-label">Model score</span>
              <span className="verdict-score mono">{fmtScore(s)}</span>
              <span className="counter-sub">
                Threshold {fmtThreshold(threshold)} · estimated real chance of fraud {chance(est)}
              </span>
            </div>
            <div className="verdict-right">
              <span className={`badge badge-lg ${blocked ? 'badge-block' : 'badge-approve'}`}>{blocked ? 'Block' : 'Approve'}</span>
              <span className="small">
                Really: <strong>{base.Class === 1 ? 'fraud' : 'genuine'}</strong>
                {!changed && (
                  <>
                    {' '}· <span className={`outcome outcome-${o.key}`}>{o.label}</span>
                  </>
                )}
              </span>
            </div>
          </div>
          {changed && (
            <p className="small muted">
              Original payment: {eur(base.Amount)} at {fmtTime(base.Time)}, score {fmtScore(base.score)}.
            </p>
          )}

          <h3 className="bars-title">What pushed the score</h3>
          <p className="small muted">
            Starting point {model.intercept.toFixed(2)}, plus every push, gives a total of{' '}
            <strong className="mono">{z.toFixed(2)}</strong>. To be blocked, the total must reach{' '}
            <strong className="mono">{zThreshold.toFixed(2)}</strong>.
          </p>
          <ul className="bars" aria-label="Biggest contributions to this score">
            {top.map((c) => (
              <Bar key={c.name} label={niceName(c.name)} value={c.push} maxAbs={maxAbs} />
            ))}
            <Bar label={`Other ${parts.length - TOP} inputs`} value={rest} maxAbs={maxAbs} muted />
          </ul>
          <p className="small muted legend-line">
            <span className="swatch swatch-up" aria-hidden="true" /> + pushes towards fraud ·{' '}
            <span className="swatch swatch-down" aria-hidden="true" /> − pushes towards genuine
          </p>
          <div className="explain">
            <p>
              <strong>Why can&apos;t I type V1 to V28?</strong> To protect customers, the bank that released this data turned the
              original details (merchant, location, device and so on) into 28 anonymous numbers called V1 to V28. It used a
              method called <em>PCA</em> (principal component analysis: it mixes many columns into a few new ones). Nobody outside
              the bank knows what each V means, so they cannot be set by hand. Amount and time of day are the only inputs left in
              plain form.
            </p>
            <p>
              <strong>Why does the amount barely move the score?</strong> In this model the amount has a small weight (
              {amountCoef.toFixed(3)}), and it is used on a log scale, so going from €10 to €1,000 adds only{' '}
              {amountJump.toFixed(2)} to the total. The V numbers carry most of the signal.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

function Bar({ label, value, maxAbs, muted }) {
  const width = `${(Math.abs(value) / maxAbs) * 50}%`;
  const up = value >= 0;
  return (
    <li className={`bar-row ${muted ? 'bar-muted' : ''}`}>
      <span className="bar-label">{label}</span>
      <span className="bar-track" aria-hidden="true">
        <span className={`bar-fill ${up ? 'bar-up' : 'bar-down'}`} style={up ? { left: '50%', width } : { right: '50%', width }} />
        <span className="bar-axis" />
      </span>
      <span className="bar-value mono">
        {up ? '+' : '−'}
        {Math.abs(value).toFixed(2)}
      </span>
    </li>
  );
}
