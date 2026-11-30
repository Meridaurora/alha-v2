const { calculateBmi, bmiCategory, generateRecommendations } = require('../../src/services/health');

describe('calculateBmi', () => {
  test('computes weight / height² rounded to one decimal', () => {
    expect(calculateBmi(70, 175)).toBe(22.9);
  });

  test('returns 0 for invalid input instead of crashing', () => {
    expect(calculateBmi(0, 175)).toBe(0);
    expect(calculateBmi(70, 0)).toBe(0);
    expect(calculateBmi(-5, 175)).toBe(0);
  });
});

describe('bmiCategory (WHO thresholds)', () => {
  test.each([
    [0, 'Unknown'],
    [18.4, 'Underweight'],
    [18.5, 'Normal weight'],
    [24.9, 'Normal weight'],
    [25.0, 'Overweight'],
    [29.9, 'Overweight'],
    [30.0, 'Obese'],
  ])('BMI %p → %p', (bmi, expected) => {
    expect(bmiCategory(bmi)).toBe(expected);
  });
});

describe('generateRecommendations', () => {
  const healthy = { age: 30, weightKg: 65, heightCm: 170, waterMl: 2500, sleepHrs: 8, steps: 10000 };

  test('healthy input keeps a full score and low risk', () => {
    const r = generateRecommendations(healthy);
    expect(r.wellness_score).toBe(100);
    expect(r.risk_level).toBe('Low');
    expect(r.ml_prediction).toBeNull();
  });

  test('each problem area deducts points', () => {
    // obese (-30), very low water (-20), <5 h sleep (-25), sedentary (-20) → 5
    const r = generateRecommendations({ age: 40, weightKg: 110, heightCm: 170, waterMl: 500, sleepHrs: 4, steps: 1000 });
    expect(r.wellness_score).toBe(5);
    expect(r.risk_level).toBe('High');
    expect(r.advice.length).toBeGreaterThanOrEqual(4);
  });

  test('score never goes below 0', () => {
    const r = generateRecommendations({ age: 40, weightKg: 200, heightCm: 150, waterMl: 0, sleepHrs: 0, steps: 0 });
    expect(r.wellness_score).toBeGreaterThanOrEqual(0);
  });

  test('moderate band is 50–74', () => {
    // overweight (-15), slightly low water (-10) → 75 ... add short sleep (-15) → 60
    const r = generateRecommendations({ age: 30, weightKg: 80, heightCm: 170, waterMl: 1900, sleepHrs: 6, steps: 8000 });
    expect(r.wellness_score).toBe(60);
    expect(r.risk_level).toBe('Moderate');
  });

  test('minors need 8 hours of sleep', () => {
    const r = generateRecommendations({ ...healthy, age: 16, sleepHrs: 7.5 });
    expect(r.wellness_score).toBe(85);
  });

  test('ML prediction is attached as a secondary signal when a model is given', () => {
    const fakeModel = { predict: () => 'Low' };
    const r = generateRecommendations(healthy, fakeModel);
    expect(r.ml_prediction).toMatch(/Predictive model assessment: Low/);
    expect(r.risk_level).toBe('Low'); // rule-based result is not overridden
  });

  test('a failing model does not break the analysis', () => {
    const broken = { predict: () => { throw new Error('boom'); } };
    expect(generateRecommendations(healthy, broken).ml_prediction).toBeNull();
  });
});
