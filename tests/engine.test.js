/**
 * Unit tests for scheduling, dependencies, critical path, and allocations
 */
const test = require('node:test');
const assert = require('node:assert');
const { 
  parsePredecessors, 
  topologicalSort, 
  scheduleProject, 
  calculateTaskCosts, 
  analyzeResourceAllocations 
} = require('../js/engine.js');

test('parsePredecessors parses links correctly', () => {
  const result = parsePredecessors('1FS, 2SS, 3FF, 4SF');
  assert.strictEqual(result.length, 4);
  assert.deepStrictEqual(result[0], { id: 1, type: 'FS' });
  assert.deepStrictEqual(result[1], { id: 2, type: 'SS' });
  assert.deepStrictEqual(result[2], { id: 3, type: 'FF' });
  assert.deepStrictEqual(result[3], { id: 4, type: 'SF' });
  
  // Default type
  const defaultRes = parsePredecessors('5');
  assert.deepStrictEqual(defaultRes[0], { id: 5, type: 'FS' });
});

test('topologicalSort detects cycles and orders tasks', () => {
  const acyclicTasks = [
    { id: 1, predecessors: '' },
    { id: 2, predecessors: '1FS' },
    { id: 3, predecessors: '2FS' }
  ];
  const sortRes = topologicalSort(acyclicTasks);
  assert.strictEqual(sortRes.hasCycle, false);
  assert.strictEqual(sortRes.orderedTasks[0].id, 1);
  assert.strictEqual(sortRes.orderedTasks[1].id, 2);
  assert.strictEqual(sortRes.orderedTasks[2].id, 3);

  const cyclicTasks = [
    { id: 1, predecessors: '3FS' },
    { id: 2, predecessors: '1FS' },
    { id: 3, predecessors: '2FS' }
  ];
  const cycleRes = topologicalSort(cyclicTasks);
  assert.strictEqual(cycleRes.hasCycle, true);
});

test('scheduleProject calculates date shifts and critical path', () => {
  const tasks = [
    { id: 1, start: '2026-06-01', end: '2026-06-04', duration: 3, predecessors: '', progress: 0 },
    { id: 2, start: '2026-06-01', end: '2026-06-06', duration: 5, predecessors: '1FS', progress: 0 },
    { id: 3, start: '2026-06-01', end: '2026-06-03', duration: 2, predecessors: '2SS', progress: 0 }
  ];

  const result = scheduleProject(tasks);
  assert.strictEqual(result.hasCycle, false);

  const t1 = result.tasks.find(t => t.id === 1);
  const t2 = result.tasks.find(t => t.id === 2);
  const t3 = result.tasks.find(t => t.id === 3);

  assert.strictEqual(t1.start, '2026-06-01');
  assert.strictEqual(t1.end, '2026-06-04');

  assert.strictEqual(t2.start, '2026-06-04');
  assert.strictEqual(t2.end, '2026-06-09');

  assert.strictEqual(t3.start, '2026-06-04');
  assert.strictEqual(t3.end, '2026-06-06');

  assert.strictEqual(t2.critical, true);
  assert.strictEqual(t2.float, 0);

  assert.strictEqual(t1.critical, true);
  assert.strictEqual(t1.float, 0);

  assert.strictEqual(t3.critical, false);
  assert.strictEqual(t3.float, 3);
});

test('calculateTaskCosts handles rates and rollups', () => {
  const task = {
    id: 1,
    duration: 5,
    progress: 50,
    fixedCost: 200,
    assignees: [1, 2]
  };

  const resources = [
    { id: 1, name: 'Dev', type: 'work', rate: 100 },
    { id: 2, name: 'Cement', type: 'material', rate: 50 }
  ];

  const costs = calculateTaskCosts(task, resources);

  assert.strictEqual(costs.fixedCost, 200);
  assert.strictEqual(costs.resourceCost, 4250);
  assert.strictEqual(costs.totalPlannedCost, 4450);

  assert.strictEqual(costs.actualCost, 2325);
  assert.strictEqual(costs.variance, -2125);
});

test('analyzeResourceAllocations catches over-allocated weeks', () => {
  const resources = [
    { id: 1, name: 'Dev', type: 'work', rate: 50 }
  ];

  const tasks = [
    { id: 10, start: '2026-06-01', end: '2026-06-06', duration: 5, assignees: [1] },
    { id: 11, start: '2026-06-01', end: '2026-06-06', duration: 5, assignees: [1] }
  ];

  const allocations = analyzeResourceAllocations(tasks, resources);
  const devAllocations = allocations.get(1);

  assert.strictEqual(devAllocations.size, 1);
  assert.strictEqual(devAllocations.has('2026-05-31'), true);
});

test('scheduleProject propagates shifts backward when predecessor moves earlier', () => {
  const tasks = [
    { id: 1, start: '2026-06-01', end: '2026-06-03', duration: 2, predecessors: '', progress: 0 },
    { id: 2, start: '2026-06-05', end: '2026-06-10', duration: 5, predecessors: '1FS', progress: 0 }
  ];

  // Initial schedule should align successor task 2 to start immediately after predecessor task 1 finishes
  const result = scheduleProject(tasks);
  const t2 = result.tasks.find(t => t.id === 2);
  assert.strictEqual(t2.start, '2026-06-03');

  // Now move predecessor 1 earlier
  result.tasks[0].start = '2026-05-25';
  
  const shiftedResult = scheduleProject(result.tasks);
  const t1Shifted = shiftedResult.tasks.find(t => t.id === 1);
  const t2Shifted = shiftedResult.tasks.find(t => t.id === 2);

  assert.strictEqual(t1Shifted.start, '2026-05-25');
  assert.strictEqual(t1Shifted.end, '2026-05-27');
  
  // Successor task 2 should follow task 1 backward
  assert.strictEqual(t2Shifted.start, '2026-05-27');
  assert.strictEqual(t2Shifted.end, '2026-06-01');
});
