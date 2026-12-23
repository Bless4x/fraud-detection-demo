import React from 'react';
import { int, pct, fmtThreshold } from './format.js';

export default function HowItWorks({ data }) {
  const { metrics: m, model, txs } = data;
  const raw = m.data_checks_raw;
  const parts = m.split_parts;
  const steps = [
    {
      title: 'The data',
      body: (
        <>
          {int(raw.rows)} real card payments made by European cardholders over two days in September 2013, published on
          Kaggle. Only {int(raw.fraud_rows)} are fraud ({pct(raw.fraud_rate, 2)}). Amounts are in euros. Exact duplicate rows were
          removed first.
        </>
      ),
    },
    {
      title: 'Split by time, like real life',
      body: (
        <>
          The oldest 60% of payments ({int(parts[0].rows)}) taught the model. The next 20% ({int(parts[1].rows)}) were used to make
          choices. The newest 20% ({int(parts[2].rows)}) were kept as a final exam. A bank can only learn from the past and is
          judged on the future, so the test must work the same way.
        </>
      ),
    },
    {
      title: 'Turn each payment into numbers',
      body: (
        <>
          The model reads {model.features.length} inputs: the 28 anonymous V numbers, the amount (on a <em>log scale</em>, which
          squeezes huge amounts closer to small ones) and the time of day (placed on a circle so 23:59 sits next to 00:00). Each input
          is then <em>standardised</em>: the training average is subtracted and the result divided by the typical spread, so all
          inputs are on a similar scale.
        </>
      ),
    },
    {
      title: 'Add up the pushes (logistic regression)',
      body: (
        <>
          Each input has a learnt weight, called a <em>coefficient</em>. Input × weight is a push towards fraud (+) or towards genuine
          (−). The model adds every push to a starting value. That total is the <em>log-odds</em> (a way of writing a chance where 0
          means 50/50 and every +2.3 makes the odds of fraud about 10 times higher). A squashing curve, the <em>sigmoid</em>, turns it into
          a score between 0 and 1. That is the whole model, which is why your browser can run it exactly.
        </>
      ),
    },
    {
      title: 'Give fraud extra weight while learning',
      body: (
        <>
          Fraud is so rare that a model can ignore it and still look good. So during training each fraud counted as much as about{' '}
          {int(Math.round(m.chosen_model.fraud_weight_ratio))} genuine payments (this is called a <em>class weight</em>). Side effect:
          every score is pushed up, which is why the threshold sits so close to 1.
        </>
      ),
    },
    {
      title: 'Pick the cut-off by money, not habit',
      body: (
        <>
          A missed fraud costs the bank the full amount. Blocking a good customer is priced at €{model.costs.false_positive_cost} (support
          call, embarrassment, risk of losing them). Checking a caught fraud costs €{model.costs.true_positive_cost}. On the middle 20% of
          data every possible cut-off was tried and the cheapest kept: {fmtThreshold(model.threshold)}.
        </>
      ),
    },
  ];

  return (
    <section id="how" className="card section" aria-labelledby="how-title">
      <div className="section-head">
        <p className="kicker">For beginners</p>
        <h2 id="how-title">How it works</h2>
      </div>
      <ol className="steps">
        {steps.map((s) => (
          <li key={s.title}>
            <h3>{s.title}</h3>
            <p>{s.body}</p>
          </li>
        ))}
      </ol>
      <div className="explain">
        <h3>Words used on this page</h3>
        <dl className="glossary">
          <dt>Score</dt>
          <dd>The model&apos;s output for one payment, from 0 (looks genuine) to 1 (looks like fraud).</dd>
          <dt>Threshold</dt>
          <dd>The cut-off. Payments scoring at or above it are blocked.</dd>
          <dt>False alarm</dt>
          <dd>A genuine customer who was blocked by mistake.</dd>
          <dt>Recall</dt>
          <dd>Of all the frauds, the share the model caught.</dd>
          <dt>Precision</dt>
          <dd>Of all the payments the model blocked, the share that really were fraud.</dd>
          <dt>Estimated real chance of fraud</dt>
          <dd>The score with the extra fraud weight taken back out. A rough guide, not an exact probability.</dd>
        </dl>
      </div>
      <div className="explain honesty">
        <h3>Where the numbers on this page come from</h3>
        <ul>
          <li>
            The model (averages, spreads, {model.coefficients.length} coefficients, starting value and threshold) is the trained file from
            the fraud-detection project, copied unchanged. Your browser does the scoring.
          </li>
          <li>
            The stream holds {int(txs.length)} test-period payments: every fraud plus a fixed random sample of genuine ones. A check
            script confirms the browser&apos;s scores match the Python project&apos;s to about 15 decimal places, with identical
            block/approve decisions.
          </li>
          <li>The threshold section is computed from all {int(parts[2].rows)} test-period payments.</li>
          <li>The scorecard is copied from the project&apos;s results file. Nothing is invented or rounded up.</li>
        </ul>
        <p className="small muted">This is a learning project on public data from 2013, not a production fraud system.</p>
      </div>
    </section>
  );
}
