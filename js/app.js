/**
 * Horizon PM Main Application Coordinator
 */

class ProjectManagementApp {
  constructor() {
    this.state = null;
    this.activeTab = 'tab-gantt';

    // Sub-view Controllers
    this.gantt = null;
    this.pdm = null;
    this.planner = null;
    this.kanban = null;
    this.finance = null;
    this.custom = null;
    this.dashboard = null;
    this.integration = null;

    this.init();
  }

  init() {
    // 1. Load Initial State
    this.state = loadProjectState();

    // 2. Initialize Controllers
    this.gantt = new GanttChartController(this);
    this.pdm = new PDMController(this);
    this.planner = new TeamPlannerController(this);
    this.kanban = new AgileKanbanController(this);
    this.finance = new FinancialController(this);
    this.custom = new CustomFieldsController(this);
    this.dashboard = new DashboardController(this);
    this.integration = new IntegrationController(this);

    // 3. Bind Event Listeners
    this.bindGlobalEvents();
    
    // 4. Perform initial schedule and draw
    this.rescheduleAndRefresh();
  }

  bindGlobalEvents() {
    // Tab Toggling
    const navItems = document.querySelectorAll('.nav-item');
    navItems.forEach(item => {
      item.addEventListener('click', () => {
        const tabId = item.getAttribute('data-tab');
        
        // Update nav-item class active
        navItems.forEach(nav => nav.classList.remove('active'));
        item.classList.add('active');

        // Update view panel active
        const panels = document.querySelectorAll('.view-panel');
        panels.forEach(p => p.classList.remove('active'));
        document.getElementById(tabId).classList.add('active');

        this.activeTab = tabId;
        this.renderActiveTab();
      });
    });

    // New Project Button
    document.getElementById('btn-new-project').addEventListener('click', () => {
      if (confirm('Are you sure you want to start a fresh project? This will clear all tasks, resources, and custom fields.')) {
        this.state = {
          title: 'Untitled Project Plan',
          sprints: [],
          resources: [],
          customFields: [],
          tasks: []
        };
        document.getElementById('project-title-text').textContent = this.state.title;
        document.getElementById('project-template-selector').value = '';
        this.rescheduleAndRefresh();
        this.showNotification('New project initialized.', 'success');
      }
    });

    // Template Selector
    const templateSel = document.getElementById('project-template-selector');
    templateSel.addEventListener('change', (e) => {
      const selected = e.target.value;
      if (!selected) return;
      if (confirm(`Switching templates will overwrite current changes. Continue?`)) {
        this.state = getTemplateState(selected);
        this.rescheduleAndRefresh();
        this.showNotification(`Loaded ${selected.toUpperCase()} Project Roadmap.`, 'success');
      }
    });

    // Project Name Editable Header
    const projectTitle = document.getElementById('project-title-text');
    projectTitle.textContent = this.state.title || 'Horizon PM Project';
    projectTitle.addEventListener('blur', (e) => {
      this.state.title = e.target.textContent.trim();
      this.saveProject();
    });

    // Save Plan Button
    document.getElementById('btn-save-project').addEventListener('click', () => {
      this.saveProject();
      this.showNotification('Project plan saved locally.', 'success');
    });

    // Set Baseline Button
    document.getElementById('btn-set-baseline').addEventListener('click', () => {
      this.setBaseline();
    });

    // Export JSON Button
    document.getElementById('btn-export-json').addEventListener('click', () => {
      const json = exportStateToJSON(this.state);
      const blob = new Blob([json], { type: 'application/json' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `${this.state.title.toLowerCase().replace(/\s+/g, '_')}_project_plan.json`;
      link.click();
      this.showNotification('JSON Project file exported.', 'success');
    });

    // Import JSON file input events
    const importBtn = document.getElementById('btn-import-json-trigger');
    const importInput = document.getElementById('import-json-file');
    
    importBtn.addEventListener('click', () => {
      importInput.click();
    });

    importInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (evt) => {
        const imported = importStateFromJSON(evt.target.result);
        if (imported) {
          this.state = imported;
          document.getElementById('project-title-text').textContent = this.state.title;
          this.rescheduleAndRefresh();
          this.showNotification('Project plan imported successfully.', 'success');
        } else {
          alert('Failed to parse file. Make sure it is a valid Horizon PM JSON project file.');
        }
      };
      reader.readAsText(file);
    });

    // Task add buttons
    document.getElementById('btn-add-task-gantt').addEventListener('click', () => this.showTaskEditModal(null));

    // Modals Cancel/Submit Actions
    document.getElementById('btn-close-task-modal').addEventListener('click', () => this.hideTaskModal());
    document.getElementById('btn-cancel-task-modal').addEventListener('click', () => this.hideTaskModal());
    document.getElementById('form-task').addEventListener('submit', (e) => this.handleTaskFormSubmit(e));

    // Resource manager open/close
    document.getElementById('btn-manage-resources').addEventListener('click', () => this.showResourcesModal());
    document.getElementById('btn-close-resources-modal').addEventListener('click', () => this.hideResourcesModal());
    document.getElementById('form-resource').addEventListener('submit', (e) => this.handleResourceFormSubmit(e));
  }

  setBaseline() {
    this.state.tasks.forEach(task => {
      const costs = calculateTaskCosts(task, this.state.resources);
      task.baseline = {
        start: task.start,
        end: task.end,
        duration: task.duration,
        cost: costs.totalPlannedCost
      };
    });

    this.rescheduleAndRefresh();
    this.showNotification('Project schedule and budget baseline captured.', 'success');
  }

  saveProject() {
    saveProjectState(this.state);
  }

  saveAndRefresh() {
    this.saveProject();
    this.renderActiveTab();
    this.updateHeaderKPIs();
  }

  rescheduleAndRefresh() {
    const result = scheduleProject(this.state.tasks);
    this.state.tasks = result.tasks;

    if (result.hasCycle) {
      this.showNotification('Circular dependency detected! Schedule updates paused.', 'danger');
    }

    this.saveAndRefresh();
  }

  renderActiveTab() {
    switch (this.activeTab) {
      case 'tab-gantt':
        this.gantt.render();
        break;
      case 'tab-pdm':
        this.pdm.render();
        break;
      case 'tab-planner':
        this.planner.render();
        break;
      case 'tab-kanban':
        this.kanban.render();
        break;
      case 'tab-finance':
        this.finance.render();
        break;
      case 'tab-custom':
        this.custom.render();
        break;
      case 'tab-dashboard':
        this.dashboard.render();
        break;
    }
  }

  updateHeaderKPIs() {
    const tasks = this.state.tasks;
    const resources = this.state.resources;

    let totalDuration = 0;
    let completedDuration = 0;
    tasks.forEach(t => {
      totalDuration += t.duration;
      completedDuration += t.duration * (t.progress / 100);
    });

    let overallProgress = 0;
    if (totalDuration > 0) {
      overallProgress = Math.round((completedDuration / totalDuration) * 100);
    }

    let totalBudget = 0;
    let totalActual = 0;

    tasks.forEach(t => {
      const costs = calculateTaskCosts(t, resources);
      const baseCost = t.baseline ? (t.baseline.cost || costs.totalPlannedCost) : costs.totalPlannedCost;
      totalBudget += baseCost;
      totalActual += costs.actualCost;
    });

    document.getElementById('project-progress-bar').style.width = `${overallProgress}%`;
    document.getElementById('project-progress-text').textContent = `${overallProgress}%`;
    document.getElementById('project-budget-text').textContent = `$${totalBudget.toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
    
    const actualCostEl = document.getElementById('project-actual-cost-text');
    actualCostEl.textContent = `$${totalActual.toLocaleString('en-US', { minimumFractionDigits: 2 })}`;

    if (totalActual > totalBudget) {
      actualCostEl.style.color = 'var(--danger)';
    } else {
      actualCostEl.style.color = 'var(--text-secondary)';
    }
  }

  showNotification(msg, type) {
    if (this.integration) {
      this.integration.showToast(msg, type);
    }
  }

  // --- Task Modal CRUD ---

  showTaskEditModal(taskId) {
    const modal = document.getElementById('modal-task');
    const form = document.getElementById('form-task');
    const titleEl = document.getElementById('task-modal-title');
    form.reset();

    const sprintSelect = document.getElementById('task-sprint');
    sprintSelect.innerHTML = '<option value="none">None (Waterfall)</option>';
    (this.state.sprints || []).forEach(s => {
      const opt = document.createElement('option');
      opt.value = s.id;
      opt.textContent = s.name;
      sprintSelect.appendChild(opt);
    });

    const resCheckboxes = document.getElementById('task-resource-checkboxes');
    resCheckboxes.innerHTML = '';
    
    this.state.resources.forEach(r => {
      const wrap = document.createElement('div');
      wrap.className = 'checkbox-wrapper';
      wrap.innerHTML = `
        <label>
          <input type="checkbox" name="assignees" value="${r.id}" id="chk-res-${r.id}">
          <span>${r.name} (${r.type})</span>
        </label>
      `;
      resCheckboxes.appendChild(wrap);
    });

    const customFieldsContainer = document.getElementById('modal-task-custom-fields-container');
    customFieldsContainer.innerHTML = '';
    const customFields = this.state.customFields || [];

    const editableCustomFields = customFields.filter(cf => cf.type !== 'formula');
    if (editableCustomFields.length > 0) {
      const sectionHeader = document.createElement('h4');
      sectionHeader.style.fontSize = '12px';
      sectionHeader.style.marginTop = '12px';
      sectionHeader.style.marginBottom = '6px';
      sectionHeader.style.borderBottom = '1px solid var(--border-color)';
      sectionHeader.style.paddingBottom = '4px';
      sectionHeader.textContent = 'Custom Fields';
      customFieldsContainer.appendChild(sectionHeader);

      editableCustomFields.forEach(cf => {
        const group = document.createElement('div');
        group.className = 'form-group';
        group.innerHTML = `
          <label for="task-cf-${cf.title.replace(/\s+/g, '-')}" class="form-label">${cf.title}</label>
          <input type="${cf.type === 'number' ? 'number' : 'text'}" 
                 id="task-cf-${cf.title.replace(/\s+/g, '-')}" 
                 class="input-field" 
                 name="cf-${cf.title}" 
                 placeholder="${cf.type === 'number' ? '0' : 'Enter value'}">
        `;
        customFieldsContainer.appendChild(group);
      });
    }

    if (taskId) {
      titleEl.textContent = 'Edit Detailed Task Settings';
      const task = this.state.tasks.find(t => t.id === taskId);
      if (!task) return;

      document.getElementById('task-id').value = task.id;
      document.getElementById('task-name').value = task.name;
      document.getElementById('task-start-date').value = task.start;
      document.getElementById('task-duration').value = task.duration;
      document.getElementById('task-predecessors').value = task.predecessors || '';
      document.getElementById('task-progress').value = task.progress;
      document.getElementById('task-fixed-cost').value = task.fixedCost || 0;
      
      document.getElementById('task-sprint').value = task.sprint || 'none';
      document.getElementById('task-kanban-status').value = task.kanbanStatus || 'backlog';

      if (task.assignees) {
        task.assignees.forEach(resId => {
          const chk = document.getElementById(`chk-res-${resId}`);
          if (chk) chk.checked = true;
        });
      }

      editableCustomFields.forEach(cf => {
        const input = document.getElementById(`task-cf-${cf.title.replace(/\s+/g, '-')}`);
        if (input && task.customFields && task.customFields[cf.title] !== undefined) {
          input.value = task.customFields[cf.title];
        }
      });

    } else {
      titleEl.textContent = 'Create New Project Task';
      document.getElementById('task-id').value = '';
      document.getElementById('task-start-date').value = formatDate(new Date());
    }

    modal.classList.add('active');
  }

  hideTaskModal() {
    document.getElementById('modal-task').classList.remove('active');
  }

  handleTaskFormSubmit(e) {
    e.preventDefault();

    const taskIdStr = document.getElementById('task-id').value;
    const name = document.getElementById('task-name').value.trim();
    const start = document.getElementById('task-start-date').value;
    const duration = parseInt(document.getElementById('task-duration').value, 10) || 0;
    const predecessors = document.getElementById('task-predecessors').value.trim();
    const progress = Math.min(100, Math.max(0, parseInt(document.getElementById('task-progress').value, 10) || 0));
    const fixedCost = parseFloat(document.getElementById('task-fixed-cost').value) || 0;
    
    const sprint = document.getElementById('task-sprint').value;
    let kanbanStatus = document.getElementById('task-kanban-status').value;

    const assignees = [];
    const checkedRes = document.querySelectorAll('input[name="assignees"]:checked');
    checkedRes.forEach(chk => {
      assignees.push(parseInt(chk.value, 10));
    });

    const customFields = {};
    const cfInputs = document.querySelectorAll('#modal-task-custom-fields-container input');
    cfInputs.forEach(input => {
      const fieldName = input.name.replace('cf-', '');
      customFields[fieldName] = input.value;
    });

    if (progress === 100) {
      kanbanStatus = 'done';
    }

    if (taskIdStr) {
      const task = this.state.tasks.find(t => t.id === parseInt(taskIdStr, 10));
      if (task) {
        task.name = name;
        task.start = start;
        task.duration = duration;
        task.predecessors = predecessors;
        task.progress = progress;
        task.fixedCost = fixedCost;
        task.assignees = assignees;
        task.sprint = sprint;
        task.kanbanStatus = kanbanStatus;
        task.customFields = customFields;
      }
      this.showNotification(`Task "${name}" updated.`, 'success');
    } else {
      const maxId = this.state.tasks.reduce((max, t) => t.id > max ? t.id : max, 0);
      const newTask = {
        id: maxId + 1,
        name,
        start,
        duration,
        predecessors,
        progress,
        fixedCost,
        assignees,
        sprint,
        kanbanStatus,
        customFields
      };
      this.state.tasks.push(newTask);
      this.showNotification(`Task "${name}" created.`, 'success');
    }

    this.hideTaskModal();
    this.rescheduleAndRefresh();
  }

  deleteTask(taskId) {
    this.state.tasks = this.state.tasks.filter(t => t.id !== taskId);
    
    this.state.tasks.forEach(t => {
      if (t.predecessors) {
        const newPreds = t.predecessors.split(',')
          .map(p => p.trim())
          .filter(p => !p.startsWith(taskId.toString()))
          .join(', ');
        t.predecessors = newPreds;
      }
    });

    this.rescheduleAndRefresh();
  }

  // --- Resource Pool Modal CRUD ---

  showResourcesModal() {
    const modal = document.getElementById('modal-resources');
    this.renderResourceListTable();
    modal.classList.add('active');
  }

  hideResourcesModal() {
    document.getElementById('modal-resources').classList.remove('active');
  }

  renderResourceListTable() {
    const listBody = document.getElementById('resources-list-body');
    listBody.innerHTML = '';
    const resources = this.state.resources;

    if (resources.length === 0) {
      listBody.innerHTML = '<tr><td colspan="5" style="text-align: center; color: var(--text-muted);">No resources found. Add one on the left panel!</td></tr>';
      return;
    }

    resources.forEach(r => {
      const tr = document.createElement('tr');
      
      let rateUnit = r.type === 'work' ? '/hr' : (r.type === 'material' ? '/unit' : ' flat');

      tr.innerHTML = `
        <td class="font-semibold">${r.name}</td>
        <td><span class="project-meta-badge">${r.type}</span></td>
        <td>$${r.rate}${rateUnit}</td>
        <td>${r.type === 'work' ? `$${r.overtimeRate}/hr` : '-'}</td>
        <td>
          <button class="btn btn-secondary btn-sm" id="btn-del-res-${r.id}">Delete</button>
        </td>
      `;

      const delBtn = tr.querySelector(`#btn-del-res-${r.id}`);
      delBtn.addEventListener('click', () => this.handleDeleteResource(r.id, r.name));

      listBody.appendChild(tr);
    });
  }

  handleResourceFormSubmit(e) {
    e.preventDefault();
    
    const name = document.getElementById('res-name').value.trim();
    const type = document.getElementById('res-type').value;
    const rate = parseFloat(document.getElementById('res-rate').value) || 0;
    const overtimeRate = parseFloat(document.getElementById('res-overtime-rate').value) || 0;

    const maxId = this.state.resources.reduce((max, r) => r.id > max ? r.id : max, 0);

    const newRes = {
      id: maxId + 1,
      name,
      type,
      rate,
      overtimeRate
    };

    this.state.resources.push(newRes);
    this.saveProject();
    this.renderResourceListTable();
    document.getElementById('form-resource').reset();
    this.showNotification(`Resource "${name}" added to team.`, 'success');
    
    this.renderActiveTab();
  }

  handleDeleteResource(resId, name) {
    if (confirm(`Remove resource "${name}"? This will unassign this resource from all tasks.`)) {
      this.state.resources = this.state.resources.filter(r => r.id !== resId);
      
      this.state.tasks.forEach(t => {
        if (t.assignees) {
          t.assignees = t.assignees.filter(id => id !== resId);
        }
      });

      this.saveProject();
      this.renderResourceListTable();
      this.showNotification(`Removed resource "${name}".`, 'warning');
      this.rescheduleAndRefresh();
    }
  }
}

// Instantiate and start on load
window.addEventListener('DOMContentLoaded', () => {
  window.app = new ProjectManagementApp();
});
