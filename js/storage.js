/**
 * Horizon PM State & LocalStorage Controller
 */

// Handle conditional imports between browser (global) and Node (CommonJS)
let _formatDate, _addDays, _scheduleProject;
if (typeof require !== 'undefined') {
  const engine = require('./engine.js');
  _formatDate = engine.formatDate;
  _addDays = engine.addDays;
  _scheduleProject = engine.scheduleProject;
} else {
  _formatDate = formatDate;
  _addDays = addDays;
  _scheduleProject = scheduleProject;
}

const STORAGE_KEY = 'horizon_pm_project_state';

// Default resources
const DEFAULT_RESOURCES = {
  software: [
    { id: 1, name: 'Senior Developer', type: 'work', rate: 75, overtimeRate: 110 },
    { id: 2, name: 'UX/UI Designer', type: 'work', rate: 60, overtimeRate: 90 },
    { id: 3, name: 'QA Engineer', type: 'work', rate: 50, overtimeRate: 75 }
  ],
  construction: [
    { id: 1, name: 'Site Supervisor', type: 'work', rate: 80, overtimeRate: 120 },
    { id: 2, name: 'Concrete Mix (Material)', type: 'material', rate: 150, overtimeRate: 0 },
    { id: 3, name: 'Framing Steel (Material)', type: 'material', rate: 200, overtimeRate: 0 }
  ],
  marketing: [
    { id: 1, name: 'Marketing Manager', type: 'work', rate: 65, overtimeRate: 95 },
    { id: 2, name: 'Content Copywriter', type: 'work', rate: 45, overtimeRate: 65 },
    { id: 3, name: 'Ad Spend Budget (Cost)', type: 'cost', rate: 1500, overtimeRate: 0 }
  ]
};

// Default templates
const TEMPLATES = {
  software: {
    title: 'Horizon Software Release Roadmap',
    sprints: [
      { id: 'sprint-1', name: 'Sprint 1 - Core Framework', start: _formatDate(new Date()), end: _formatDate(_addDays(new Date(), 14)) },
      { id: 'sprint-2', name: 'Sprint 2 - UI & Launch', start: _formatDate(_addDays(new Date(), 14)), end: _formatDate(_addDays(new Date(), 28)) }
    ],
    resources: DEFAULT_RESOURCES.software,
    customFields: [
      { title: 'Risk Level', type: 'text', useIndicators: false },
      { title: 'Delay Risk', type: 'formula', formula: '[Duration] * (100 - [Progress])', useIndicators: true, indicatorRules: { red: 300, yellow: 100, enabled: true } }
    ],
    tasks: [
      { id: 1, name: 'Requirements Workshops', start: _formatDate(new Date()), duration: 3, predecessors: '', progress: 100, fixedCost: 500, assignees: [1], sprint: 'sprint-1', kanbanStatus: 'done', customFields: { 'Risk Level': 'Low' } },
      { id: 2, name: 'Architecture & System Design', start: _formatDate(_addDays(new Date(), 3)), duration: 4, predecessors: '1FS', progress: 100, fixedCost: 0, assignees: [1, 2], sprint: 'sprint-1', kanbanStatus: 'done', customFields: { 'Risk Level': 'Medium' } },
      { id: 3, name: 'Database Schemas Setup', start: _formatDate(_addDays(new Date(), 7)), duration: 2, predecessors: '2FS', progress: 100, fixedCost: 0, assignees: [1], sprint: 'sprint-1', kanbanStatus: 'done', customFields: { 'Risk Level': 'Low' } },
      { id: 4, name: 'Backend API Development', start: _formatDate(_addDays(new Date(), 9)), duration: 7, predecessors: '3FS', progress: 80, fixedCost: 1000, assignees: [1], sprint: 'sprint-1', kanbanStatus: 'progress', customFields: { 'Risk Level': 'High' } },
      { id: 5, name: 'Frontend Application Layouts', start: _formatDate(_addDays(new Date(), 9)), duration: 9, predecessors: '3FS', progress: 40, fixedCost: 0, assignees: [2], sprint: 'sprint-2', kanbanStatus: 'progress', customFields: { 'Risk Level': 'Medium' } },
      { id: 6, name: 'Security Audits & Testing', start: _formatDate(_addDays(new Date(), 18)), duration: 4, predecessors: '4FS,5FS', progress: 0, fixedCost: 1200, assignees: [3], sprint: 'sprint-2', kanbanStatus: 'todo', customFields: { 'Risk Level': 'High' } },
      { id: 7, name: 'Production Cloud Deployment', start: _formatDate(_addDays(new Date(), 22)), duration: 0, predecessors: '6FS', progress: 0, fixedCost: 300, assignees: [1, 3], sprint: 'sprint-2', kanbanStatus: 'backlog', customFields: { 'Risk Level': 'Medium' } }
    ]
  },
  construction: {
    title: 'Commercial Complex Renovation Plan',
    sprints: [
      { id: 'sprint-1', name: 'Phase 1: Foundations', start: _formatDate(new Date()), end: _formatDate(_addDays(new Date(), 15)) }
    ],
    resources: DEFAULT_RESOURCES.construction,
    customFields: [
      { title: 'Material Cost Variance', type: 'formula', formula: '[ResourceCost] - [BaselineCost]', useIndicators: true, indicatorRules: { red: 500, yellow: 100, enabled: true } }
    ],
    tasks: [
      { id: 1, name: 'Site Clearing & Surveying', start: _formatDate(new Date()), duration: 4, predecessors: '', progress: 100, fixedCost: 2000, assignees: [1], sprint: 'none', kanbanStatus: 'done', customFields: {} },
      { id: 2, name: 'Excavation & Earthwork', start: _formatDate(_addDays(new Date(), 4)), duration: 5, predecessors: '1FS', progress: 100, fixedCost: 3500, assignees: [1], sprint: 'none', kanbanStatus: 'done', customFields: {} },
      { id: 3, name: 'Concrete Foundation Pouring', start: _formatDate(_addDays(new Date(), 9)), duration: 6, predecessors: '2FS', progress: 80, fixedCost: 8000, assignees: [2], sprint: 'sprint-1', kanbanStatus: 'progress', customFields: {} },
      { id: 4, name: 'Structural Framing Erecting', start: _formatDate(_addDays(new Date(), 15)), duration: 10, predecessors: '3FS', progress: 0, fixedCost: 12000, assignees: [3], sprint: 'none', kanbanStatus: 'todo', customFields: {} },
      { id: 5, name: 'HVAC & Electrical Installation', start: _formatDate(_addDays(new Date(), 15)), duration: 8, predecessors: '3SS', progress: 10, fixedCost: 6000, assignees: [1], sprint: 'none', kanbanStatus: 'todo', customFields: {} },
      { id: 6, name: 'Roof Shingling & Cladding', start: _formatDate(_addDays(new Date(), 25)), duration: 6, predecessors: '4FS', progress: 0, fixedCost: 4000, assignees: [3], sprint: 'none', kanbanStatus: 'backlog', customFields: {} },
      { id: 7, name: 'Final Safety Inspections', start: _formatDate(_addDays(new Date(), 31)), duration: 0, predecessors: '5FS,6FS', progress: 0, fixedCost: 500, assignees: [1], sprint: 'none', kanbanStatus: 'backlog', customFields: {} }
    ]
  },
  marketing: {
    title: 'Q3 Enterprise Product Launch Campaign',
    sprints: [
      { id: 'sprint-1', name: 'Sprint 1: Creative & Prep', start: _formatDate(new Date()), end: _formatDate(_addDays(new Date(), 10)) }
    ],
    resources: DEFAULT_RESOURCES.marketing,
    customFields: [
      { title: 'Workload Days', type: 'formula', formula: '[Duration] * 8', useIndicators: false }
    ],
    tasks: [
      { id: 1, name: 'Market Competitor Audits', start: _formatDate(new Date()), duration: 3, predecessors: '', progress: 100, fixedCost: 200, assignees: [1], sprint: 'none', kanbanStatus: 'done', customFields: {} },
      { id: 2, name: 'Copywriting & Content Development', start: _formatDate(_addDays(new Date(), 3)), duration: 5, predecessors: '1FS', progress: 90, fixedCost: 0, assignees: [2], sprint: 'sprint-1', kanbanStatus: 'progress', customFields: {} },
      { id: 3, name: 'Ad Graphic Creatives Design', start: _formatDate(_addDays(new Date(), 3)), duration: 4, predecessors: '1FS', progress: 100, fixedCost: 400, assignees: [1], sprint: 'sprint-1', kanbanStatus: 'done', customFields: {} },
      { id: 4, name: 'Social Landing Page Development', start: _formatDate(_addDays(new Date(), 8)), duration: 4, predecessors: '2FS,3FS', progress: 10, fixedCost: 800, assignees: [1, 2], sprint: 'sprint-1', kanbanStatus: 'todo', customFields: {} },
      { id: 5, name: 'Paid Ads Configuration & Launch', start: _formatDate(_addDays(new Date(), 12)), duration: 3, predecessors: '4FS', progress: 0, fixedCost: 0, assignees: [3], sprint: 'none', kanbanStatus: 'backlog', customFields: {} },
      { id: 6, name: 'Press Releases Distribution', start: _formatDate(_addDays(new Date(), 15)), duration: 0, predecessors: '5FS', progress: 0, fixedCost: 1500, assignees: [1], sprint: 'none', kanbanStatus: 'backlog', customFields: {} }
    ]
  }
};

/**
 * Loads project state from LocalStorage.
 * If none exists, preloads the Software Release Template.
 * @returns {Object} The project state
 */
function loadProjectState() {
  const data = localStorage.getItem(STORAGE_KEY);
  if (data) {
    try {
      const state = JSON.parse(data);
      // Ensure date conversions or structural fields exist
      if (state.tasks && state.resources) {
        return state;
      }
    } catch (e) {
      console.error('Failed to parse local storage state, using default templates', e);
    }
  }

  // If no state exists, initialize with Software template
  return getTemplateState('software');
}

/**
 * Saves the current state to LocalStorage.
 * @param {Object} state - Current project state
 */
function saveProjectState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

/**
 * Returns a fresh state from one of the templates, pre-scheduled
 * and with an initialized baseline.
 * @param {string} templateKey - 'software', 'construction', or 'marketing'
 * @returns {Object} State object
 */
function getTemplateState(templateKey) {
  const template = TEMPLATES[templateKey] || TEMPLATES.software;
  
  // Clone template data
  const state = JSON.parse(JSON.stringify(template));
  
  // 1. Run scheduling pass
  const result = _scheduleProject(state.tasks);
  state.tasks = result.tasks;

  // 2. Set an initial baseline snapshot so that comparisons display immediately
  state.tasks.forEach(task => {
    task.baseline = {
      start: task.start,
      end: task.end,
      duration: task.duration,
      cost: calculateBaselineCost(task, state.resources)
    };
  });

  return state;
}

// Internal helper to establish baseline cost snapshot
function calculateBaselineCost(task, resources) {
  const fixedCost = parseFloat(task.fixedCost) || 0;
  let resCost = 0;
  const resMap = new Map(resources.map(r => [r.id, r]));
  const assignees = Array.isArray(task.assignees) ? task.assignees : [];

  assignees.forEach(id => {
    const res = resMap.get(id);
    if (!res) return;
    if (res.type === 'work') {
      resCost += task.duration * 8 * (parseFloat(res.rate) || 0);
    } else {
      resCost += parseFloat(res.rate) || 0;
    }
  });
  return fixedCost + resCost;
}

/**
 * Formulates a JSON download for the user.
 * @param {Object} state - The current state to export
 * @returns {string} Stringified JSON data
 */
function exportStateToJSON(state) {
  return JSON.stringify(state, null, 2);
}

/**
 * Parses a JSON string to restore project state.
 * @param {string} jsonStr - The json data
 * @returns {Object|null} State object or null if invalid
 */
function importStateFromJSON(jsonStr) {
  try {
    const parsed = JSON.parse(jsonStr);
    if (parsed.tasks && Array.isArray(parsed.tasks) && parsed.resources && Array.isArray(parsed.resources)) {
      // Schedule the imported tasks just to ensure alignment
      const result = _scheduleProject(parsed.tasks);
      parsed.tasks = result.tasks;
      return parsed;
    }
  } catch (e) {
    console.error('Error importing JSON project state', e);
  }
  return null;
}

// CommonJS Exports for Node.js Testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { 
    TEMPLATES, 
    loadProjectState, 
    saveProjectState, 
    getTemplateState, 
    exportStateToJSON, 
    importStateFromJSON 
  };
}
