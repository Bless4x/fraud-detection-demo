// The fraud model, run in the browser.
// A straight port of fraud/data.py build_features() and fraud/model.py FraudModel
// from the fraud-detection project. No training happens here: the numbers come
// from models/fraud_logreg.json, copied unchanged into public/data/model.json.

const SECONDS_PER_DAY = 24 * 60 * 60;

// Turn one raw transaction into the 31 model inputs, in the model's feature order.
// tx: { Time, Amount, V1..V28 }
export function buildFeatures(model, tx) {
  const hours = (tx.Time % SECONDS_PER_DAY) / 3600;
  const derived = {
    log_amount: Math.log1p(tx.Amount),
    hour_sin: Math.sin((2 * Math.PI * hours) / 24),
    hour_cos: Math.cos((2 * Math.PI * hours) / 24),
  };
  return model.features.map((name) => (name in derived ? derived[name] : tx[name]));
}

// Standardise each input with the training-period mean and spread.
export function scaledFeatures(model, tx) {
  const x = buildFeatures(model, tx);
  return x.map((v, i) => (v - model.mean[i]) / model.scale[i]);
}

// How much each feature pushes the log-odds up (towards fraud) or down.
export function contributions(model, tx) {
  const z = scaledFeatures(model, tx);
  return model.features.map((name, i) => ({
    name,
    scaled: z[i],
    coefficient: model.coefficients[i],
    push: z[i] * model.coefficients[i],
  }));
}

// Log-odds: intercept plus the sum of every push.
export function logit(model, tx) {
  const z = scaledFeatures(model, tx);
  let total = 0;
  for (let i = 0; i < z.length; i += 1) total += z[i] * model.coefficients[i];
  return total + model.intercept;
}

export function sigmoid(z) {
  return 1 / (1 + Math.exp(-z));
}

// The model's score between 0 and 1. Inflated by the class weight used in training.
export function score(model, tx) {
  return sigmoid(logit(model, tx));
}

// The score with the class weight undone: a rough real-world chance of fraud.
// Same formula as fraud.metrics.undo_class_weight.
export function estimatedProbability(model, s) {
  const p = Math.min(Math.max(s, 1e-12), 1 - 1e-12);
  const odds = p / (1 - p) / model.fraud_weight;
  return odds / (1 + odds);
}

// Block when score >= threshold, exactly like the project.
export function isBlocked(s, threshold) {
  return s >= threshold;
}

// Rows in sample.json are arrays; turn one into a named object.
export function rowToTx(columns, row) {
  const tx = {};
  columns.forEach((c, i) => {
    tx[c] = row[i];
  });
  return tx;
}
