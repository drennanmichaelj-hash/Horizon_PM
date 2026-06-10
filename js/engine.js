/**
 * Horizon PM Scheduling & Calculation Engine
 */

// --- Date Utility Functions ---

function parseDate(dateStr) {
  if (!dateStr) return new Date();
  return new Date(dateStr + 'T00:00:00');
}

function formatDate(date) {
  if (!date || isNaN(date.getTime())) return '';
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function addDays(date, days) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

function diffDays(date1, date2) {
  const d1 = new Date(date1.getFullYear(), date1.getMonth(), date1.getDate());
  const d2 = new Date(date2.getFullYear(), date2.getMonth(), date2.getDate());
  const diffTime = d1.getTime() - d2.getTime();
  return Math.round(diffTime / (1000 * 60 * 60 * 24));
}

// --- Predecessor Parser ---
// Parses a predecessor string like "1FS, 2SS" into structured objects
function parsePredecessors(predStr) {
  if (!predStr || typeof predStr !== 'string') return [];
  return predStr.split(',')
    .map(p => p.trim())
    .filter(p => p.length > 0)
    .map(p => {
      const match = p.match(/^(\d+)(FS|SS|FF|SF)?$/i);
      if (!match) return null;
      return {
        id: parseInt(match[1], 10),
        type: (match[2] || 'FS').toUpperCase()
      };
    })
    .filter(p => p !== null);
}

// Format predecessors array back to string
function formatPredecessors(preds) {
  if (!preds || !Array.isArray(preds)) return '';
  return preds.map(p => `${p.id}${p.type}`).join(', ');
}

// --- Scheduling Engine ---

/**
 * Perform a topological sort on tasks to detect circular dependencies
 * and order them for propagation.
 * @param {Array} tasks - List of task objects
 * @returns {Object} { orderedTasks, hasCycle }
 */
function topologicalSort(tasks) {
  const adjList = new Map();
  const inDegree = new Map();
  const taskMap = new Map(tasks.map(t => [t.id, t]));

  // Initialize
  tasks.forEach(t => {
    adjList.set(t.id, []);
    inDegree.set(t.id, 0);
  });

  // Build Graph (Predecessor -> Successor)
  tasks.forEach(task => {
    const preds = parsePredecessors(task.predecessors);
    preds.forEach(pred => {
      // Only link if predecessor exists in the project
      if (taskMap.has(pred.id)) {
        adjList.get(pred.id).push(task.id);
        inDegree.set(task.id, inDegree.get(task.id) + 1);
      }
    });
  });

  // Queue of tasks with 0 in-degree
  const queue = [];
  tasks.forEach(t => {
    if (inDegree.get(t.id) === 0) {
      queue.push(t.id);
    }
  });

  const orderedIds = [];
  while (queue.length > 0) {
    const currId = queue.shift();
    orderedIds.push(currId);

    const neighbors = adjList.get(currId) || [];
    neighbors.forEach(neighborId => {
      inDegree.set(neighborId, inDegree.get(neighborId) - 1);
      if (inDegree.get(neighborId) === 0) {
        queue.push(neighborId);
      }
    });
  }

  const hasCycle = orderedIds.length !== tasks.length;
  const orderedTasks = orderedIds.map(id => taskMap.get(id));
  
  // If there's a cycle, append remaining un-ordered tasks at the end
  if (hasCycle) {
    const orderedSet = new Set(orderedIds);
    tasks.forEach(t => {
      if (!orderedSet.has(t.id)) {
        orderedTasks.push(t);
      }
    });
  }

  return { orderedTasks, hasCycle };
}

/**
 * Propagates scheduling changes down the dependency chain
 * @param {Array} tasks - List of all tasks
 * @returns {Object} { tasks, hasCycle }
 */
function scheduleProject(tasks) {
  if (!tasks || tasks.length === 0) return { tasks: [], hasCycle: false };

  // 1. Sort topologically
  const { orderedTasks, hasCycle } = topologicalSort(tasks);
  if (hasCycle) {
    // If there is a cycle, we cannot reliably auto-schedule. Return tasks unmodified but flag cycle.
    return { tasks, hasCycle: true };
  }

  const taskMap = new Map(tasks.map(t => [t.id, t]));

  // 2. Forward Pass: Adjust dates based on predecessors
  orderedTasks.forEach(task => {
    const preds = parsePredecessors(task.predecessors);
    if (preds.length === 0) {
      // No predecessors: ensure finish matches start + duration
      const start = parseDate(task.start);
      const end = addDays(start, task.duration);
      task.start = formatDate(start);
      task.end = formatDate(end);
      return;
    }

    let earliestStart = null;

    preds.forEach(pred => {
      const predTask = taskMap.get(pred.id);
      if (!predTask) return;

      const pStart = parseDate(predTask.start);
      const pEnd = parseDate(predTask.end);
      let calculatedStart = null;

      switch (pred.type) {
        case 'FS':
          // Finish-to-Start: Task can't start until pred finishes
          calculatedStart = pEnd;
          break;
        case 'SS':
          // Start-to-Start: Task can't start until pred starts
          calculatedStart = pStart;
          break;
        case 'FF':
          // Finish-to-Finish: Task can't finish until pred finishes
          // Finish = Start + Duration => Start = Finish - Duration
          calculatedStart = addDays(pEnd, -task.duration);
          break;
        case 'SF':
          // Start-to-Finish: Task can't finish until pred starts
          // Finish = Start + Duration => Start = PredStart - Duration
          calculatedStart = addDays(pStart, -task.duration);
          break;
      }

      if (calculatedStart) {
        if (earliestStart === null || calculatedStart > earliestStart) {
          earliestStart = calculatedStart;
        }
      }
    });

    if (earliestStart !== null) {
      task.start = formatDate(earliestStart);
    }

    // Always compute end based on start and duration
    const start = parseDate(task.start);
    const end = addDays(start, task.duration);
    task.start = formatDate(start);
    task.end = formatDate(end);
  });

  // 3. Forward & Backward Pass for Critical Path & Float
  // Find project finish
  let projectStart = null;
  let projectFinish = null;
  tasks.forEach(t => {
    const s = parseDate(t.start);
    const e = parseDate(t.end);
    if (projectStart === null || s < projectStart) projectStart = s;
    if (projectFinish === null || e > projectFinish) projectFinish = e;
  });

  if (!projectFinish) {
    return { tasks, hasCycle: false };
  }

  // Forward Pass: set Early Start (ES) and Early Finish (EF)
  // Since we already calculated scheduled dates, ES = start, EF = end
  orderedTasks.forEach(task => {
    task.es = task.start;
    task.ef = task.end;
  });

  // Backward Pass: set Late Finish (LF) and Late Start (LS)
  // Initialize LF of all tasks to project finish
  tasks.forEach(task => {
    task.lf = formatDate(projectFinish);
    task.ls = formatDate(addDays(projectFinish, -task.duration));
  });

  // Traverse in reverse topological order to propagate late dates
  for (let i = orderedTasks.length - 1; i >= 0; i--) {
    const task = orderedTasks[i];
    const tDuration = task.duration;
    
    // LS = LF - Duration
    const lfDate = parseDate(task.lf);
    const lsDate = addDays(lfDate, -tDuration);
    task.ls = formatDate(lsDate);

    // Propagate constraint to predecessors
    const preds = parsePredecessors(task.predecessors);
    preds.forEach(pred => {
      const predTask = taskMap.get(pred.id);
      if (!predTask) return;

      const taskLS = parseDate(task.ls);
      const taskLF = parseDate(task.lf);
      let constrainedLF = parseDate(predTask.lf);

      switch (pred.type) {
        case 'FS':
          // LF(Pred) <= LS(Task)
          if (taskLS < constrainedLF) constrainedLF = taskLS;
          break;
        case 'SS':
          // LS(Pred) <= LS(Task) => LF(Pred) - Dur(Pred) <= LS(Task) => LF(Pred) <= LS(Task) + Dur(Pred)
          const ssLF = addDays(taskLS, predTask.duration);
          if (ssLF < constrainedLF) constrainedLF = ssLF;
          break;
        case 'FF':
          // LF(Pred) <= LF(Task)
          if (taskLF < constrainedLF) constrainedLF = taskLF;
          break;
        case 'SF':
          // LS(Pred) <= LF(Task) => LF(Pred) <= LF(Task) + Dur(Pred)
          const sfLF = addDays(taskLF, predTask.duration);
          if (sfLF < constrainedLF) constrainedLF = sfLF;
          break;
      }
      predTask.lf = formatDate(constrainedLF);
      predTask.ls = formatDate(addDays(constrainedLF, -predTask.duration));
    });
  }

  // 4. Calculate float (slack) and critical flag
  tasks.forEach(task => {
    const es = parseDate(task.es);
    const ls = parseDate(task.ls);
    task.float = diffDays(ls, es);
    // Task is critical if float is 0 or less
    task.critical = task.float <= 0;
  });

  return { tasks, hasCycle: false };
}

// --- Cost Budgeting Engine ---

/**
 * Calculates budget costs for a task and rolls up values
 * @param {Object} task - The task object
 * @param {Array} resources - The list of resources available
 * @returns {Object} { fixedCost, resourceCost, totalPlannedCost, actualCost, variance }
 */
function calculateTaskCosts(task, resources) {
  const fixedCost = parseFloat(task.fixedCost) || 0;
  let resourceCost = 0;
  let actualCost = fixedCost; // Start with fixed cost for actuals

  const resMap = new Map(resources.map(r => [r.id, r]));
  const assignees = Array.isArray(task.assignees) ? task.assignees : [];

  assignees.forEach(assigneeId => {
    const res = resMap.get(assigneeId);
    if (!res) return;

    // Standard hours per day: 8 hours * allocation (default 100%)
    const hoursPerDay = 8; 
    const totalPlannedHours = task.duration * hoursPerDay;
    
    // Progress-based actual hours logged
    const actualHours = (task.progress / 100) * totalPlannedHours;

    if (res.type === 'work') {
      const stdRate = parseFloat(res.rate) || 0;
      const overtimeRate = parseFloat(res.overtimeRate) || stdRate * 1.5;

      // Simple overtime simulation: say 10% of hours logged past 40 per week is overtime
      // For a single task, we can just compute standard cost
      const taskPlannedCost = totalPlannedHours * stdRate;
      const taskActualCost = actualHours * stdRate;

      resourceCost += taskPlannedCost;
      actualCost += taskActualCost;
    } else if (res.type === 'material') {
      // Material: Flat rate per unit. Assume 1 unit per task day
      const materialUnits = task.duration;
      const materialCost = materialUnits * (parseFloat(res.rate) || 0);
      
      resourceCost += materialCost;
      actualCost += (task.progress / 100) * materialCost;
    } else if (res.type === 'cost') {
      // Cost: flat fee
      const flatFee = parseFloat(res.rate) || 0;
      resourceCost += flatFee;
      actualCost += (task.progress / 100) * flatFee;
    }
  });

  const totalPlannedCost = fixedCost + resourceCost;
  const variance = actualCost - (task.baseline ? (task.baseline.cost || totalPlannedCost) : totalPlannedCost);

  return {
    fixedCost,
    resourceCost,
    totalPlannedCost,
    actualCost,
    variance
  };
}

// --- Resource Over-allocation Analyzer ---

/**
 * Aggregates allocated work hours for each resource by calendar date.
 * Identifies weeks where hours allocated exceed 40 hours.
 * @param {Array} tasks - All project tasks
 * @param {Array} resources - All project resources
 * @returns {Map} Map of Resource ID -> Set of week-start date strings where over-allocation occurs
 */
function analyzeResourceAllocations(tasks, resources) {
  const resourceAllocations = new Map(); // ResourceID -> { DateStr -> Hours }
  const overAllocations = new Map();     // ResourceID -> Set of WeekStartStrings

  resources.forEach(r => {
    resourceAllocations.set(r.id, {});
    overAllocations.set(r.id, new Set());
  });

  tasks.forEach(task => {
    const start = parseDate(task.start);
    const end = parseDate(task.end);
    const duration = task.duration;
    if (duration <= 0) return;

    const assignees = Array.isArray(task.assignees) ? task.assignees : [];
    
    assignees.forEach(resId => {
      const resAlloc = resourceAllocations.get(resId);
      if (!resAlloc) return;

      // Allocate 8 hours for each day of the task duration
      for (let i = 0; i < duration; i++) {
        const currentDate = addDays(start, i);
        const dateStr = formatDate(currentDate);

        resAlloc[dateStr] = (resAlloc[dateStr] || 0) + 8;
      }
    });
  });

  // Group daily allocations into weeks to check for 40-hour limit
  // Week start will be normalized to Sunday
  resources.forEach(r => {
    const allocations = resourceAllocations.get(r.id);
    const weeklyTotals = {}; // WeekStartStr -> Hours

    Object.keys(allocations).forEach(dateStr => {
      const date = parseDate(dateStr);
      const dayOfWeek = date.getDay(); // 0 = Sunday, 1 = Monday...
      const sunday = addDays(date, -dayOfWeek);
      const weekStartStr = formatDate(sunday);

      weeklyTotals[weekStartStr] = (weeklyTotals[weekStartStr] || 0) + allocations[dateStr];
    });

    // Flag weeks with > 40 hours
    Object.keys(weeklyTotals).forEach(weekStr => {
      if (weeklyTotals[weekStr] > 40) {
        overAllocations.get(r.id).add(weekStr);
      }
    });
  });

  return overAllocations;
}

// CommonJS Exports for Node.js Testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { 
    parseDate, 
    formatDate, 
    addDays, 
    diffDays, 
    parsePredecessors, 
    formatPredecessors, 
    topologicalSort, 
    scheduleProject, 
    calculateTaskCosts, 
    analyzeResourceAllocations 
  };
}
