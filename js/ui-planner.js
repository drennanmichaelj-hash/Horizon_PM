/**
 * Horizon PM Team Planner Controller (Swimlanes View)
 */

class TeamPlannerController {
  constructor(app) {
    this.app = app;
    this.container = document.getElementById('planner-swimlanes');
    this.draggedTaskId = null;
  }

  render() {
    this.container.innerHTML = '';
    const tasks = this.app.state.tasks;
    const resources = this.app.state.resources;

    if (resources.length === 0) {
      this.container.innerHTML = '<div class="card" style="text-align: center; color: var(--text-muted);">No resources defined. Please click "Manage Resources" in the Gantt tab to add your team.</div>';
      return;
    }

    // 1. Run over-allocation analysis
    const overAllocationsMap = analyzeResourceAllocations(tasks, resources);

    // 2. Generate swimlanes
    resources.forEach(res => {
      const resTasks = tasks.filter(t => t.assignees && t.assignees.includes(res.id));
      
      // Calculate total work hours allocated to this resource
      let totalWorkHours = 0;
      resTasks.forEach(t => {
        // Assume 8 hours/day allocation
        totalWorkHours += t.duration * 8;
      });

      // Check if over-allocated in any week
      const overAllocatedWeeks = overAllocationsMap.get(res.id) || new Set();
      const isOverAllocated = overAllocatedWeeks.size > 0;

      const lane = document.createElement('div');
      lane.className = `resource-lane ${isOverAllocated ? 'overallocated' : ''}`;
      lane.setAttribute('data-resource-id', res.id);

      // Left column: Resource description & metadata
      const laneHeader = document.createElement('div');
      laneHeader.className = 'resource-lane-header';
      
      let rateUnit = res.type === 'work' ? '/hr' : (res.type === 'material' ? '/unit' : ' flat');
      let rateText = `$${res.rate}${rateUnit}`;

      laneHeader.innerHTML = `
        <div class="resource-info">
          <h4>${res.name}</h4>
          <span class="res-badge">${res.type}</span>
        </div>
        <div class="resource-metrics">
          <div>Rate: <span class="font-semibold">${rateText}</span></div>
          <div>Total Load: <span class="font-semibold">${totalWorkHours} hrs</span></div>
          ${isOverAllocated ? `
            <div style="color: #b45309; font-weight: 700; margin-top: 8px; font-size: 11px;">
              ⚠️ Over-allocated (${overAllocatedWeeks.size} wk${overAllocatedWeeks.size > 1 ? 's' : ''})
            </div>
          ` : ''}
        </div>
      `;
      lane.appendChild(laneHeader);

      // Right column: Drag-and-drop tasks container
      const laneContent = document.createElement('div');
      laneContent.className = 'resource-lane-content';
      laneContent.setAttribute('data-resource-id', res.id);

      // Bind drag and drop events to the content area
      laneContent.addEventListener('dragover', (e) => this.handleDragOver(e, laneContent));
      laneContent.addEventListener('dragenter', () => laneContent.classList.add('drag-hover'));
      laneContent.addEventListener('dragleave', () => laneContent.classList.remove('drag-hover'));
      laneContent.addEventListener('drop', (e) => this.handleDrop(e, res.id, laneContent));

      // Append assigned task cards
      if (resTasks.length === 0) {
        const placeholder = document.createElement('span');
        placeholder.style.color = 'var(--text-muted)';
        placeholder.style.fontSize = '12px';
        placeholder.textContent = 'No tasks assigned (Drag tasks here)';
        laneContent.appendChild(placeholder);
      } else {
        resTasks.forEach(task => {
          const card = document.createElement('div');
          card.className = 'planner-task-card';
          card.draggable = true;
          card.setAttribute('data-task-id', task.id);

          card.innerHTML = `
            <h5>WBS ${tasks.indexOf(task) + 1}: ${task.name}</h5>
            <div class="task-duration">${task.duration} days | ${task.progress}%</div>
          `;

          // Card Drag events
          card.addEventListener('dragstart', (e) => {
            this.draggedTaskId = task.id;
            e.dataTransfer.setData('text/plain', task.id);
            card.style.opacity = '0.5';
          });

          card.addEventListener('dragend', () => {
            card.style.opacity = '1';
            this.draggedTaskId = null;
          });

          laneContent.appendChild(card);
        });
      }

      lane.appendChild(laneContent);
      this.container.appendChild(lane);
    });

    // Unassigned Tasks Row (so users can drag tasks to assignees)
    const unassignedTasks = tasks.filter(t => !t.assignees || t.assignees.length === 0);
    if (unassignedTasks.length > 0) {
      const lane = document.createElement('div');
      lane.className = 'resource-lane';
      lane.style.borderStyle = 'dashed';

      const laneHeader = document.createElement('div');
      laneHeader.className = 'resource-lane-header';
      laneHeader.innerHTML = `
        <div class="resource-info">
          <h4>Unassigned Tasks</h4>
          <span class="res-badge" style="background-color: var(--danger-light); color: var(--danger);">Alert</span>
        </div>
        <div class="resource-metrics">
          <span class="text-xs text-slate-500">Drag tasks from here to assign resources.</span>
        </div>
      `;
      lane.appendChild(laneHeader);

      const laneContent = document.createElement('div');
      laneContent.className = 'resource-lane-content';
      laneContent.style.backgroundColor = '#fffafb';
      
      laneContent.addEventListener('dragover', (e) => this.handleDragOver(e, laneContent));
      laneContent.addEventListener('dragenter', () => laneContent.classList.add('drag-hover'));
      laneContent.addEventListener('dragleave', () => laneContent.classList.remove('drag-hover'));
      laneContent.addEventListener('drop', (e) => this.handleDrop(e, 'unassigned', laneContent));

      unassignedTasks.forEach(task => {
        const card = document.createElement('div');
        card.className = 'planner-task-card';
        card.style.borderColor = 'var(--danger)';
        card.draggable = true;
        card.setAttribute('data-task-id', task.id);

        card.innerHTML = `
          <h5>WBS ${tasks.indexOf(task) + 1}: ${task.name}</h5>
          <div class="task-duration">${task.duration} days | ${task.progress}%</div>
        `;

        card.addEventListener('dragstart', (e) => {
          this.draggedTaskId = task.id;
          e.dataTransfer.setData('text/plain', task.id);
          card.style.opacity = '0.5';
        });

        card.addEventListener('dragend', () => {
          card.style.opacity = '1';
          this.draggedTaskId = null;
        });

        laneContent.appendChild(card);
      });

      lane.appendChild(laneContent);
      this.container.appendChild(lane);
    }
  }

  handleDragOver(e, container) {
    e.preventDefault();
    container.classList.add('drag-hover');
  }

  handleDrop(e, targetResourceId, container) {
    e.preventDefault();
    container.classList.remove('drag-hover');
    
    const taskIdStr = e.dataTransfer.getData('text/plain');
    const taskId = parseInt(taskIdStr, 10);
    if (isNaN(taskId)) return;

    const task = this.app.state.tasks.find(t => t.id === taskId);
    if (!task) return;

    if (!task.assignees) task.assignees = [];

    if (targetResourceId === 'unassigned') {
      // Clear all assignees
      task.assignees = [];
      this.app.saveAndRefresh();
      this.app.showNotification(`Task "${task.name}" unassigned.`, 'warning');
      return;
    }

    // Reassign task
    if (task.assignees.includes(targetResourceId)) return;

    task.assignees = [targetResourceId];
    this.app.saveAndRefresh();
    
    const res = this.app.state.resources.find(r => r.id === targetResourceId);
    this.app.showNotification(`Assigned "${task.name}" to ${res ? res.name : 'resource'}.`, 'success');
  }
}

// CommonJS Exports for Node.js Testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { TeamPlannerController };
}
