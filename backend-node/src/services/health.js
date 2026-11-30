/**
 * Health logic: BMI and the rule-based recommendation engine.
 * Direct port of utils.py from the FastAPI version.
 *
 * The engine is rule-based and explainable. The ML model is only a
 * secondary signal and never overrides the rule-based result.
 */

function calculateBmi(weightKg, heightCm) {
  if (heightCm <= 0 || weightKg <= 0) return 0.0;
  const heightM = heightCm / 100;
  return Math.round((weightKg / (heightM * heightM)) * 10) / 10;
}

function bmiCategory(bmi) {
  if (bmi <= 0) return 'Unknown';
  if (bmi < 18.5) return 'Underweight';
  if (bmi < 25.0) return 'Normal weight';
  if (bmi < 30.0) return 'Overweight';
  return 'Obese';
}

const fmt = (n) => n.toLocaleString('en-US');

// Python prints floats like 7.0 and 22.5; keep the same text in the messages
const pyFloat = (n) => (Number.isInteger(n) ? n.toFixed(1) : String(n));

function generateRecommendations({ age, weightKg, heightCm, waterMl, sleepHrs, steps }, model = null) {
  const findings = [];
  const advice = [];
  let score = 100;

  const bmi = calculateBmi(weightKg, heightCm);
  const bmiCat = bmiCategory(bmi);

  // 1. BMI
  if (bmi > 0) {
    if (bmi < 18.5) {
      findings.push(`Your BMI is ${pyFloat(bmi)} (${bmiCat}). Low body weight can affect immune function, bone density, and energy levels.`);
      advice.push('Gradually increase caloric intake with nutrient-dense foods: nuts, legumes, whole grains, lean protein.');
      score -= 20;
    } else if (bmi < 25.0) {
      findings.push(`Your BMI is ${pyFloat(bmi)} (${bmiCat}). Your weight is within a healthy range.`);
    } else if (bmi < 30.0) {
      findings.push(`Your BMI is ${pyFloat(bmi)} (${bmiCat}). Modest weight reduction would reduce strain on your cardiovascular system and joints.`);
      advice.push('Aim for a modest caloric deficit (300–500 kcal/day) through portion control and reduced processed food intake.');
      score -= 15;
    } else {
      findings.push(`Your BMI is ${pyFloat(bmi)} (${bmiCat}). Elevated BMI increases risk for type 2 diabetes, hypertension, and joint disease.`);
      advice.push('Consult a registered dietitian for a structured weight management plan. Even a 5–10% reduction in body weight produces measurable health benefits.');
      score -= 30;
    }
  }

  // 2. Water (~30 ml per kg body weight)
  const waterTarget = weightKg > 0 ? Math.trunc(weightKg * 30) : 2000;
  if (waterMl < waterTarget * 0.6) {
    findings.push(`Your reported water intake (${waterMl} ml) is significantly below the estimated daily target (~${waterTarget} ml for your weight).`);
    advice.push('Aim to drink water consistently throughout the day. Dehydration impairs cognitive function, thermoregulation, and metabolic efficiency.');
    score -= 20;
  } else if (waterMl < waterTarget * 0.85) {
    findings.push(`Your water intake (${waterMl} ml) is slightly below the recommended level (~${waterTarget} ml).`);
    advice.push('Increase daily water intake gradually. Consider keeping a water bottle accessible at all times.');
    score -= 10;
  } else {
    findings.push(`Your hydration level (${waterMl} ml) meets or exceeds the daily target. Well done.`);
  }

  // 3. Sleep
  const sleepMin = age < 18 ? 8.0 : 7.0;
  if (sleepHrs < 5.0) {
    findings.push(`You reported only ${pyFloat(sleepHrs)} hours of sleep. Chronic sleep deprivation (<6 h) is associated with increased cortisol, impaired immune response, and metabolic dysregulation.`);
    advice.push('Prioritise sleep hygiene: maintain a consistent sleep schedule, avoid screens 60 minutes before bed, and keep your sleeping environment cool and dark.');
    score -= 25;
  } else if (sleepHrs < sleepMin) {
    findings.push(`Your sleep duration (${pyFloat(sleepHrs)} h) is below the recommended minimum for your age group (${sleepMin.toFixed(1)}–9 h).`);
    advice.push('Aim to extend sleep by 30–60 minutes per night. Even small improvements in sleep duration have measurable effects on mood and metabolic health.');
    score -= 15;
  } else if (sleepHrs > 9.5) {
    findings.push(`You reported ${pyFloat(sleepHrs)} hours of sleep, which is above average. Consistently oversleeping may indicate fatigue, low activity, or an underlying health issue.`);
    advice.push('If you consistently feel unrefreshed despite long sleep, consider discussing this with a healthcare provider.');
    score -= 5;
  } else {
    findings.push(`Your sleep duration (${pyFloat(sleepHrs)} h) is within the healthy range.`);
  }

  // 4. Steps
  if (steps < 3000) {
    findings.push(`Your step count (${fmt(steps)} steps) indicates a largely sedentary day. Sedentary behaviour is independently linked to cardiovascular disease, even in otherwise active individuals.`);
    advice.push('Introduce short walking breaks every 60–90 minutes during prolonged sitting. A goal of 7,000–10,000 steps per day is associated with significantly reduced all-cause mortality.');
    score -= 20;
  } else if (steps < 6000) {
    findings.push(`Your step count (${fmt(steps)} steps) is below the commonly recommended 7,000–10,000 daily steps.`);
    advice.push('Consider adding one 20–30 minute brisk walk to your daily routine.');
    score -= 10;
  } else if (steps >= 10000) {
    findings.push(`Your step count (${fmt(steps)} steps) exceeds the 10,000-step benchmark — excellent physical activity level.`);
  } else {
    findings.push(`Your step count (${fmt(steps)} steps) is within the acceptable range.`);
  }

  // 5. Age-specific notes
  if (age >= 50) {
    advice.push('At your age, prioritise resistance training to preserve muscle mass (sarcopenia), and ensure adequate calcium and vitamin D intake.');
  } else if (age < 25) {
    advice.push('At your age, nutritional quality has a long-term impact on bone density and cardiovascular baseline. Establishing healthy habits now will compound over decades.');
  }

  // 6. Score and risk level
  score = Math.max(0, Math.min(100, score));
  let riskLevel;
  let summary;
  if (score >= 75) {
    riskLevel = 'Low';
    summary = 'Your overall health indicators are in a positive range. Maintain your current habits and address any flagged areas.';
  } else if (score >= 50) {
    riskLevel = 'Moderate';
    summary = 'Several health indicators fall below optimal levels. Targeted improvements in the flagged areas could meaningfully enhance your wellbeing.';
  } else {
    riskLevel = 'High';
    summary = 'Multiple health indicators are outside healthy ranges. The recommendations below are prioritised — consider consulting a healthcare professional.';
  }

  // 7. ML model (secondary signal)
  let mlPrediction = null;
  if (model) {
    try {
      const mlCat = model.predict([age, bmi, waterMl, sleepHrs, steps]);
      mlPrediction = `Predictive model assessment: ${mlCat}. (Used as a supplementary signal alongside rule-based analysis.)`;
    } catch {
      mlPrediction = null;
    }
  }

  return {
    bmi,
    bmi_category: bmiCat,
    summary,
    findings,
    advice,
    wellness_score: score,
    risk_level: riskLevel,
    ml_prediction: mlPrediction,
  };
}

module.exports = { calculateBmi, bmiCategory, generateRecommendations };
