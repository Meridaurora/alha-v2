/**
 * Logistic regression risk model, running in plain JavaScript.
 *
 * The model was trained in Python (scikit-learn Pipeline: StandardScaler +
 * LogisticRegression). Its parameters were exported to data/model.json:
 *   mean, scale      -> StandardScaler
 *   coef, intercept  -> LogisticRegression (one row per class)
 *
 * Prediction = class with the highest linear score after scaling,
 * which is exactly what scikit-learn's predict() does.
 */
const path = require('path');
const fs = require('fs');

function loadModel(file = path.join(__dirname, '..', 'data', 'model.json')) {
  const params = JSON.parse(fs.readFileSync(file, 'utf8'));
  return createModel(params);
}

function createModel({ mean, scale, coef, intercept, classes }) {
  return {
    classes,
    predict(features) {
      if (features.length !== mean.length) {
        throw new Error(`Expected ${mean.length} features, got ${features.length}`);
      }
      const x = features.map((v, i) => (v - mean[i]) / scale[i]);
      let best = 0;
      let bestScore = -Infinity;
      coef.forEach((row, k) => {
        const s = row.reduce((sum, w, i) => sum + w * x[i], intercept[k]);
        if (s > bestScore) {
          bestScore = s;
          best = k;
        }
      });
      return classes[best];
    },
  };
}

module.exports = { loadModel, createModel };
