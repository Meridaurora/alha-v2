/**
 * Food database search (port of food_data.search_food).
 *
 * Scoring:
 *   100  exact name match
 *    90  exact alias match
 *    70  name or alias starts with the query
 *    50  name or alias contains the query
 */
const FOODS = require('../data/foods.json');

const normalize = (text) => text.toLowerCase().trim();

function searchFood(query, topN = 5, foods = FOODS) {
  const q = normalize(query || '');
  if (!q) return [];

  const results = [];
  for (const item of foods) {
    const name = normalize(item.name);
    const aliases = item.aliases.map(normalize);

    let score = 0;
    if (name === q) score = 100;
    else if (aliases.includes(q)) score = 90;
    else if (name.startsWith(q) || aliases.some((a) => a.startsWith(q))) score = 70;
    else if (name.includes(q) || aliases.some((a) => a.includes(q))) score = 50;

    if (score > 0) {
      results.push({
        name: item.name,
        calories: item.calories,
        serving: item.serving,
        category: item.category,
        score,
      });
    }
  }

  // Array.prototype.sort is stable, so equal scores keep database order (same as Python)
  results.sort((a, b) => b.score - a.score);
  return results.slice(0, topN);
}

module.exports = { searchFood, FOODS };
