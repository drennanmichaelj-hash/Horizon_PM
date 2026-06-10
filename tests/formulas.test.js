/**
 * Unit tests for custom fields and formula evaluations
 */
const test = require('node:test');
const assert = require('node:assert');
const { safeEval, evaluateFormula, getGraphicalIndicator } = require('../js/formulas.js');

test('safeEval evaluates arithmetic safely', () => {
  assert.strictEqual(safeEval('5 * (10 - 2) + 3.5'), 43.5);
  assert.strictEqual(safeEval('100 / 4'), 25);
  
  // Non-math tokens should return 0 (sanitization block)
  assert.strictEqual(safeEval('5 * 10; alert(1)'), 0);
  assert.strictEqual(safeEval('window.location'), 0);
  assert.strictEqual(safeEval('5 + abc'), 0);
  assert.strictEqual(safeEval('2 + (3 * 4'), 0);
});

test('evaluateFormula maps variables and parses formula', () => {
  const task = {
    id: 10,
    duration: 8,
    progress: 25,
    customFields: {
      'Risk Score': '4'
    }
  };

  const costData = {
    fixedCost: 100,
    resourceCost: 800,
    totalPlannedCost: 900,
    actualCost: 300,
    variance: -600
  };

  const res1 = evaluateFormula('[Duration] * 8 - [Progress]', task, costData);
  assert.strictEqual(res1, 39);

  const res2 = evaluateFormula('[ActualCost] - [FixedCost]', task, costData);
  assert.strictEqual(res2, 200);

  const res3 = evaluateFormula('[Risk Score] * [Duration]', task, costData);
  assert.strictEqual(res3, 32);
});

test('getGraphicalIndicator maps values to traffic light thresholds', () => {
  const rules = {
    enabled: true,
    red: 80,
    yellow: 40
  };

  assert.strictEqual(getGraphicalIndicator(85, rules), 'red');
  assert.strictEqual(getGraphicalIndicator(80, rules), 'red');

  assert.strictEqual(getGraphicalIndicator(50, rules), 'yellow');
  assert.strictEqual(getGraphicalIndicator(40, rules), 'yellow');

  assert.strictEqual(getGraphicalIndicator(20, rules), 'green');
  assert.strictEqual(getGraphicalIndicator(-10, rules), 'green');

  assert.strictEqual(getGraphicalIndicator(90, { enabled: false }), null);
});
