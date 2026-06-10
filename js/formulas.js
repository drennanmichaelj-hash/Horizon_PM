/**
 * Horizon PM Custom Formulas & Graphical Indicators Engine
 */

/**
 * Safely evaluates a simple mathematical string expression.
 * Disallows any alphabetic characters or syntax that could execute arbitrary code.
 * @param {string} mathExpr - Mathematical expression (e.g. "5 * (10 - 2) + 3.5")
 * @returns {number} Result of evaluation
 */
function safeEval(mathExpr) {
  // Strip all whitespace
  const sanitized = mathExpr.replace(/\s+/g, '');
  
  // Strict regex: allow ONLY numbers, decimals, and basic math operators: +, -, *, /, (, )
  const mathRegex = /^[0-9+\-*/().]+$/;
  if (!mathRegex.test(sanitized)) {
    return 0; // Return 0 for invalid/unsafe expressions
  }
  
  try {
    // Since it ONLY contains math characters, it is safe to evaluate
    const evalFn = new Function(`return (${sanitized});`);
    const result = evalFn();
    return typeof result === 'number' && !isNaN(result) ? result : 0;
  } catch (err) {
    return 0; // Return 0 on syntax errors like unbalanced parentheses
  }
}

/**
 * Evaluates a custom column formula for a given task
 * @param {string} formula - Formula string (e.g., "[Duration] * 8 - [Progress]")
 * @param {Object} task - The task object
 * @param {Object} costData - Precalculated task cost object { fixedCost, resourceCost, totalPlannedCost, actualCost, variance }
 * @param {Array} customFieldsConfig - Config list of all custom fields
 * @returns {number|string} Evaluated result
 */
function evaluateFormula(formula, task, costData, customFieldsConfig = []) {
  if (!formula || typeof formula !== 'string') return 0;
  
  let expr = formula;
  
  // 1. Identify all bracketed variable names like [Duration], [Progress], etc.
  const variableRegex = /\[([^\]]+)\]/g;
  let match;
  const variablesToReplace = [];
  
  while ((match = variableRegex.exec(formula)) !== null) {
    variablesToReplace.push(match[0]); // e.g. "[Duration]"
  }
  
  // 2. Resolve and replace each variable
  for (const varPlaceholder of variablesToReplace) {
    const varName = varPlaceholder.slice(1, -1); // Remove brackets
    let value = 0;
    
    // Check standard fields
    if (varName === 'Duration') {
      value = task.duration || 0;
    } else if (varName === 'Progress') {
      value = task.progress || 0;
    } else if (varName === 'FixedCost') {
      value = costData ? costData.fixedCost : (parseFloat(task.fixedCost) || 0);
    } else if (varName === 'ResourceCost') {
      value = costData ? costData.resourceCost : 0;
    } else if (varName === 'ActualCost') {
      value = costData ? costData.actualCost : 0;
    } else if (varName === 'BaselineCost') {
      value = task.baseline ? (task.baseline.cost || 0) : (costData ? costData.totalPlannedCost : 0);
    } else {
      // Check custom fields
      if (task.customFields && task.customFields[varName] !== undefined) {
        value = parseFloat(task.customFields[varName]);
        if (isNaN(value)) {
          value = task.customFields[varName] || 0; // Keep as string or 0
        }
      } else {
        value = 0;
      }
    }
    
    // Replace all occurrences in expression
    // If value is a string, wrap in quotes, else use numeric
    const replacement = typeof value === 'number' ? value : 0;
    expr = expr.replaceAll(varPlaceholder, replacement.toString());
  }
  
  // 3. Evaluate the sanitized math string
  return safeEval(expr);
}

/**
 * Resolves the graphical traffic light color for a field value
 * @param {number} value - The evaluated numeric value
 * @param {Object} rules - Rules object: { red: number, yellow: number, enabled: boolean }
 * @returns {string|null} "red", "yellow", "green" or null
 */
function getGraphicalIndicator(value, rules) {
  if (!rules || !rules.enabled) return null;
  
  const numValue = parseFloat(value);
  if (isNaN(numValue)) return null;
  
  const redThreshold = parseFloat(rules.red);
  const yellowThreshold = parseFloat(rules.yellow);
  
  if (!isNaN(redThreshold) && numValue >= redThreshold) {
    return 'red';
  }
  if (!isNaN(yellowThreshold) && numValue >= yellowThreshold) {
    return 'yellow';
  }
  return 'green';
}

// CommonJS Exports for Node.js Testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { 
    safeEval, 
    evaluateFormula, 
    getGraphicalIndicator 
  };
}
