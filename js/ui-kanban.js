/**
 * Horizon PM Agile Kanban Controller
 */

class AgileKanbanController {
  constructor(app) {
    this.app = app;
    this.currentSprintId = 'sprint-1'; // Default active sprint

    this.initElements();
    this.initEvents();
  }

  initElements() {
    this.sprintSelector = document.getElementById('kanban-sprint-selector');
    this.sprintBadge = document.getElementById('sprint-dates-badge');
    
    this.containers = {
      backlog: document.getElementById('kanban-container-backlog'),
      todo: document.getElementById('kanban-container-todo'),
      progress: document.getElementById('kanban-container-progress'),
      review: document.getElementById('kanban-container-review'),
      done: document.getElementById('kanban-container-done')
    };

    this.counts = {
      backlog: document.getElementById('kanban-count-backlog'),
      todo: document.getElementById('kanban-count-todo'),
      progress: document.getElementById('kanban-count-progress'),
      review: document.getElementById('kanban-count-review'),
      done: document.getElementById('kanban-count-done')
    };
  }

  initEvents() {
    // Sprint dropdown selection change
    this.sprintSelector.addEventListener('change', (e) => {
      this.currentSprintId = e.target.value;
      this.render();
    });

    // Create Sprint Button
    document.getElementById('btn-create-sprint').addEventListener('click', () => this.handleCreateSprint());

    // Bind Drag Over and Drop events for columns
    Object.keys(this.containers).forEach(status => {
      const container = this.containers[status];
      
      container.addEventListener('dragover', (e) => {
        e.preventDefault();
        container.classList.add('drag-hover');
      });

      container.addEventListener('dragenter', (e) => {
        e.preventDefault();
      });

      container.addEventListener('dragleave', () => {
        container.classList.remove('drag-hover');
      });

      container.addEventListener('drop', (e) => {
        e.preventDefault();
        container.classList.remove('drag-hover');
        
        const taskIdStr = e.dataTransfer.getData('text/plain');
        const taskId = parseInt(taskIdStr, 10);
        if (isNaN(taskId)) return;

        this.handleCardDrop(taskId, status);
      });
    });
  }

  handleCreateSprint() {
    const name = prompt('Enter Sprint Name:');
    if (!name) return;

    const startStr = prompt('Enter Start Date (YYYY-MM-DD):', formatDate(new Date()));
    if (!startStr) return;

    const durationDays = parseInt(prompt('Enter Sprint Duration in Days:', '14'), 10) || 14;
    
    // Parse dates
    const startDate = new Date(startStr + 'T00:00:00');
    if (isNaN(startDate.getTime())) {
      alert('Invalid date format');
      return;
    }
    const endDate = addDays(startDate, durationDays);

    const newSprint = {
      id: 'sprint-' + (this.app.state.sprints.length + 1),
      name: name,
      start: formatDate(startDate),
      end: formatDate(endDate)
    };

    this.app.state.sprints.push(newSprint);
    this.currentSprintId = newSprint.id;
    this.app.saveAndRefresh();
    this.app.showNotification(`Created sprint "${name}" successfully.`, 'success');
  }

  handleCardDrop(taskId, targetStatus) {
    const task = this.app.state.tasks.find(t => t.id === taskId);
    if (!task) return;

    const oldStatus = task.kanbanStatus || 'backlog';
    if (oldStatus === targetStatus) return;

    // Perform bidirectional state sync
    task.kanbanStatus = targetStatus;

    if (targetStatus === 'backlog') {
      task.sprint = 'none';
    } else {
      // If task was in backlog and is moved to ToDo/Progress, associate it with currently active sprint
      if (task.sprint === 'none' && this.currentSprintId !== 'all' && this.currentSprintId !== 'none') {
        task.sprint = this.currentSprintId;
      }
    }

    // Progress updates based on status transitions
    if (targetStatus === 'done') {
      task.progress = 100;
    } else if (targetStatus === 'progress') {
      if (task.progress === 0 || task.progress === 100) {
        task.progress = 20;
      }
    } else if (targetStatus === 'todo') {
      if (task.progress > 0) {
        task.progress = 0;
      }
    }

    this.app.saveAndRefresh();
    this.app.showNotification(`Updated "${task.name}" to ${targetStatus.toUpperCase()}`, 'success');
  }

  render() {
    // 1. Populate Sprints selector dropdown
    const sprints = this.app.state.sprints || [];
    this.sprintSelector.innerHTML = '';

    // Standard options
    const optAll = document.createElement('option');
    optAll.value = 'all';
    optAll.textContent = 'All Sprints';
    if (this.currentSprintId === 'all') optAll.selected = true;
    this.sprintSelector.appendChild(optAll);

    const optNone = document.createElement('option');
    optNone.value = 'none';
    optNone.textContent = 'Waterfall Backlog';
    if (this.currentSprintId === 'none') optNone.selected = true;
    this.sprintSelector.appendChild(optNone);

    sprints.forEach(s => {
      const opt = document.createElement('option');
      opt.value = s.id;
      opt.textContent = s.name;
      if (this.currentSprintId === s.id) opt.selected = true;
      this.sprintSelector.appendChild(opt);
    });

    // 2. Set Sprint Dates Badge
    if (this.currentSprintId === 'all') {
      this.sprintBadge.textContent = 'Showing All Tasks';
    } else if (this.currentSprintId === 'none') {
      this.sprintBadge.textContent = 'Showing Decoupled Gantt Tasks';
    } else {
      const activeSprint = sprints.find(s => s.id === this.currentSprintId);
      if (activeSprint) {
        this.sprintBadge.textContent = `${activeSprint.start} to ${activeSprint.end}`;
      } else {
        this.sprintBadge.textContent = 'No Sprint dates';
      }
    }

    // 3. Clear columns
    Object.keys(this.containers).forEach(status => {
      this.containers[status].innerHTML = '';
    });

    // 4. Populate columns
    const tasks = this.app.state.tasks;
    const resources = this.app.state.resources;
    const filteredTasks = tasks.filter(t => {
      if (this.currentSprintId === 'all') return true;
      if (this.currentSprintId === 'none') return !t.sprint || t.sprint === 'none';
      return t.sprint === this.currentSprintId;
    });

    const columnsData = { backlog: [], todo: [], progress: [], review: [], done: [] };

    filteredTasks.forEach(task => {
      let status = task.kanbanStatus || 'backlog';
      
      if (columnsData[status]) {
        columnsData[status].push(task);
      }
    });

    // Render cards and update count labels
    Object.keys(columnsData).forEach(status => {
      const list = columnsData[status];
      this.counts[status].textContent = list.length;

      if (list.length === 0) {
        this.containers[status].innerHTML = '<div class="kanban-card-placeholder" style="text-align: center; color: var(--text-muted); font-size: 11px; padding: 16px; border: 1.5px dashed var(--border-color); border-radius: 8px;">Empty</div>';
      } else {
        list.forEach(task => {
          const card = document.createElement('div');
          card.className = `kanban-card ${task.critical ? 'critical-card' : ''}`;
          card.draggable = true;
          card.setAttribute('data-task-id', task.id);

          // Find assignee avatars
          let avatarsHTML = '';
          if (task.assignees && task.assignees.length > 0) {
            task.assignees.forEach(resId => {
              const res = resources.find(r => r.id === resId);
              if (res) {
                const init = res.name.split(' ').map(n => n[0]).join('').slice(0, 2);
                avatarsHTML += `<span class="avatar-sm" title="${res.name}">${init}</span>`;
              }
            });
          }

          card.innerHTML = `
            <h4>${task.name}</h4>
            <div class="kanban-card-meta">
              <span class="kanban-card-date">${task.start}</span>
              <div class="kanban-card-assignees">
                ${avatarsHTML}
              </div>
            </div>
          `;

          // Card Drag events
          card.addEventListener('dragstart', (e) => {
            e.dataTransfer.setData('text/plain', task.id);
            card.style.opacity = '0.5';
          });

          card.addEventListener('dragend', () => {
            card.style.opacity = '1';
          });

          // Double-click opens edit modal
          card.addEventListener('dblclick', () => this.app.showTaskEditModal(task.id));

          this.containers[status].appendChild(card);
        });
      }
    });
  }
}

// CommonJS Exports for Node.js Testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { AgileKanbanController };
}
