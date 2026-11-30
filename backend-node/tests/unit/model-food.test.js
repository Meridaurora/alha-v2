const { loadModel, createModel } = require('../../src/services/model');
const { searchFood } = require('../../src/services/foodSearch');

describe('logistic regression model (exported from scikit-learn)', () => {
  const model = loadModel();

  test('has the three risk classes', () => {
    expect(model.classes.sort()).toEqual(['High', 'Low', 'Moderate']);
  });

  test('returns one of its classes', () => {
    expect(model.classes).toContain(model.predict([23, 22, 2000, 7.5, 8000]));
  });

  test('throws on the wrong number of features', () => {
    expect(() => model.predict([1, 2, 3])).toThrow(/Expected 5 features/);
  });

  test('picks the class with the highest score after scaling', () => {
    const tiny = createModel({
      mean: [0], scale: [1], classes: ['A', 'B'], coef: [[1], [-1]], intercept: [0, 0],
    });
    expect(tiny.predict([5])).toBe('A');
    expect(tiny.predict([-5])).toBe('B');
  });
});

describe('searchFood', () => {
  test('exact name scores 100 and ranks first', () => {
    const [first] = searchFood('Simit');
    expect(first).toMatchObject({ name: 'Simit', score: 100 });
  });

  test('Turkish alias finds the food', () => {
    expect(searchFood('mercimek çorbası')[0].name).toBe('Red Lentil Soup');
  });

  test('search is case-insensitive', () => {
    expect(searchFood('DONER')[0].name).toBe('Doner Kebab');
  });

  test('respects the result limit', () => {
    expect(searchFood('a', 3)).toHaveLength(3);
  });

  test('empty query returns nothing', () => {
    expect(searchFood('   ')).toEqual([]);
  });
});
