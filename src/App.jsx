import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { rowToTx, score as scoreTx, logit as logitTx, estimatedProbability } from './model.js';
import Headline from './Headline.jsx';
import Stream from './Stream.jsx';
import ThresholdExplorer from './Threshold.jsx';
import Inspector from './Inspector.jsx';
import HowItWorks from './HowItWorks.jsx';

const PORTFOLIO = 'https://blessedmasai.inkristdesigns.tech';
const REPO = 'https://github.com/Bless4x/fraud-detection';

const NAV = [
  { id: 'stream', label: 'Live stream' },
  { id: 'threshold', label: 'Threshold' },
  { id: 'inspect', label: 'Inspect' },
  { id: 'results', label: 'Results' },
  { id: 'how', label: 'How it works' },
];

async function loadJson(name) {
  const res = await fetch(`${import.meta.env.BASE_URL}data/${name}`);
  if (!res.ok) throw new Error(`Could not load ${name} (${res.status})`);
  return res.json();
}

export default function App() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [ti, setTi] = useState(null); // index into the threshold curve
  const [message, setMessage] = useState('');
  const announceTimer = useRef();

  useEffect(() => {
    Promise.all(['model.json', 'sample.json', 'curve.json', 'metrics.json'].map(loadJson))
      .then(([model, sample, curve, metrics]) => {
        // Every transaction is scored here, in the browser, with the exported model.
        const txs = sample.rows.map((r) => {
          const tx = rowToTx(sample.columns, r);
          const s = scoreTx(model, tx);
          return { ...tx, score: s, z: logitTx(model, tx), est: estimatedProbability(model, s) };
        });
        const chosenIndex = curve.points.findIndex((p) => p.threshold === curve.chosen_threshold);
        const halfIndex = curve.points.findIndex((p) => p.threshold === 0.5);
        setData({ model, sample, txs, curve, metrics, chosenIndex, halfIndex });
        setTi(chosenIndex);
      })
      .catch((e) => setError(e.message));
  }, []);

  // One polite live region for the whole page; repeated messages are briefly cleared so they are read again.
  const announce = useCallback((msg) => {
    clearTimeout(announceTimer.current);
    setMessage('');
    announceTimer.current = setTimeout(() => setMessage(msg), 60);
  }, []);
  useEffect(() => () => clearTimeout(announceTimer.current), []);

  const point = data && ti != null ? data.curve.points[ti] : null;

  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <div className="demo-banner">
        Learning project using the public Kaggle credit card fraud dataset (European cards, 2013). Not a production system.
      </div>
      <header className="site-header">
        <div className="container header-inner">
          <p className="eyebrow">Portfolio demo · Fintech · Risk</p>
          <h1>
            Fraud Detection <em>— live</em>
          </h1>
          <p className="lede">
            Watch a real fraud model judge card payments one by one, move its blocking threshold, and see exactly why it
            flags a payment. Everything runs in your browser.
          </p>
          <div className="head-actions">
            <a className="btn btn-primary" href={REPO} target="_blank" rel="noreferrer">
              View the code on GitHub
            </a>
            <a className="btn btn-outline" href={PORTFOLIO}>
              Back to portfolio
            </a>
          </div>
          <nav className="jump-nav" aria-label="Sections">
            {NAV.map((n) => (
              <a key={n.id} href={`#${n.id}`}>
                {n.label}
              </a>
            ))}
          </nav>
        </div>
      </header>

      <main id="main" className="container main">
        <div className="sr-only" aria-live="polite" aria-atomic="true">
          {message}
        </div>
        {error && (
          <p className="card error" role="alert">
            {error}. Please refresh the page.
          </p>
        )}
        {!data && !error && <p className="card loading">Loading the model and transactions…</p>}
        {data && point && (
          <>
            <Stream data={data} point={point} ti={ti} setTi={setTi} announce={announce} />
            <ThresholdExplorer data={data} ti={ti} setTi={setTi} announce={announce} />
            <Inspector data={data} point={point} announce={announce} />
            <Headline data={data} />
            <HowItWorks data={data} />
          </>
        )}
      </main>

      <footer className="footer">
        <div className="container footer-inner">
          <p>Built by Blessed Masai</p>
          <p className="muted small">
            Data: <a href="https://www.kaggle.com/datasets/mlg-ulb/creditcardfraud" target="_blank" rel="noreferrer">Kaggle credit card fraud dataset</a> (ULB Machine Learning Group). Amounts in euros.
          </p>
        </div>
      </footer>
    </>
  );
}
