const eurFmt = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2, minimumFractionDigits: 2 });
const eur0Fmt = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const intFmt = new Intl.NumberFormat('en-GB');

export const eur = (v) => eurFmt.format(v);
export const eur0 = (v) => eur0Fmt.format(v);
export const int = (v) => intFmt.format(v);
export const pct = (v, d = 1) => `${(v * 100).toFixed(d)}%`;
// For estimated chances that can sit extremely close to 0% or 100%.
export function chance(v) {
  if (v > 0.9999) return 'over 99.99%';
  if (v < 0.0001) return 'under 0.01%';
  return pct(v, v > 0.99 || v < 0.01 ? 2 : 1);
}

// Scores near 1 need many decimals to be told apart (the threshold is 0.99999575).
export function fmtScore(s) {
  if (s > 0.99999999) return '> 0.99999999';
  if (s >= 0.99) return s.toFixed(8);
  if (s >= 0.001) return s.toFixed(4);
  if (s === 0) return '0';
  return s.toExponential(1);
}

// Threshold labels for chart ticks and the slider readout.
export function fmtThreshold(t) {
  if (t >= 0.99) {
    const digits = Math.min(14, Math.max(2, Math.ceil(-Math.log10(1 - t)) + 2));
    return t.toFixed(digits).replace(/0+$/, '');
  }
  if (t >= 0.01) return t.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
  return t.toExponential(0);
}

// Seconds since the first transaction in the dataset, as "Day 2, 16:05".
// Hour 0 is the time of day of the first transaction, not necessarily midnight.
export function fmtTime(seconds) {
  const day = Math.floor(seconds / 86400) + 1;
  const rem = seconds % 86400;
  const h = Math.floor(rem / 3600);
  const m = Math.floor((rem % 3600) / 60);
  return `Day ${day}, ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export const logitOf = (p) => Math.log(p / (1 - p));
