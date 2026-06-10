/**
 * Horizon PM Financial Budgeting View Controller
 */

class FinancialController {
  constructor(app) {
    this.app = app;
    this.tableBody = document.getElementById('finance-table-body');
    
    this.lblTotalBaseline = document.getElementById('fin-total-baseline');
    this.lblTotalActual = document.getElementById('fin-total-actual');
    this.lblTotalVariance = document.getElementById('fin-total-variance');
    this.progressBar = document.getElementById('fin-budget-progress-bar');
    this.alertDiv = document.getElementById('fin-burn-alert');
  }

  render() {
    this.tableBody.innerHTML = '';
    const tasks = this.app.state.tasks;
    const resources = this.app.state.resources;

    let projectTotalBaseline = 0;
    let projectTotalActual = 0;
    let projectTotalVariance = 0;

    tasks.forEach((task, index) => {
      const costs = calculateTaskCosts(task, resources);
      
      const baselineCost = task.baseline ? (task.baseline.cost || costs.totalPlannedCost) : costs.totalPlannedCost;
      const actualCost = costs.actualCost;
      const variance = costs.variance;

      projectTotalBaseline += baselineCost;
      projectTotalActual += actualCost;
      projectTotalVariance += variance;

      // Assignee count for hours calculation
      const numAssignees = task.assignees ? task.assignees.length : 0;
      const hoursAllocated = task.duration * 8 * numAssignees;

      const tr = document.createElement('tr');
      
      // Status formatting
      let statusHTML = '';
      if (variance > 0) {
        statusHTML = '<span class="project-meta-badge" style="background-color: var(--danger-light); color: var(--danger);">Overrun</span>';
      } else if (task.progress === 100) {
        statusHTML = '<span class="project-meta-badge" style="background-color: var(--success-light); color: var(--success);">Saved</span>';
      } else {
        statusHTML = '<span class="project-meta-badge" style="background-color: var(--primary-light); color: var(--primary);">Healthy</span>';
      }

      const varClass = variance > 0 ? 'val-negative' : (variance < 0 ? 'val-positive' : '');
      const varPrefix = variance > 0 ? '+' : '';

      tr.innerHTML = `
        <td>${index + 1}</td>
        <td class="font-semibold">${task.name}</td>
        <td>$${costs.fixedCost.toFixed(2)}</td>
        <td>${hoursAllocated} hrs</td>
        <td>$${costs.resourceCost.toFixed(2)}</td>
        <td>$${baselineCost.toFixed(2)}</td>
        <td>$${actualCost.toFixed(2)}</td>
        <td class="${varClass}">${varPrefix}$${variance.toFixed(2)}</td>
        <td>${statusHTML}</td>
      `;

      this.tableBody.appendChild(tr);
    });

    // 2. Render summary panel
    this.lblTotalBaseline.textContent = `$${projectTotalBaseline.toFixed(2)}`;
    this.lblTotalActual.textContent = `$${projectTotalActual.toFixed(2)}`;
    
    const varPrefixTotal = projectTotalVariance > 0 ? '+' : '';
    this.lblTotalVariance.textContent = `${varPrefixTotal}$${projectTotalVariance.toFixed(2)}`;
    if (projectTotalVariance > 0) {
      this.lblTotalVariance.className = 'metric-val val-negative';
      this.alertDiv.style.display = 'flex';
    } else if (projectTotalVariance < 0) {
      this.lblTotalVariance.className = 'metric-val val-positive';
      this.alertDiv.style.display = 'none';
    } else {
      this.lblTotalVariance.className = 'metric-val';
      this.alertDiv.style.display = 'none';
    }

    // Budget progress burn bar percentage
    let burnPerc = 0;
    if (projectTotalBaseline > 0) {
      burnPerc = (projectTotalActual / projectTotalBaseline) * 100;
    }
    
    this.progressBar.style.width = `${Math.min(100, burnPerc)}%`;
    if (burnPerc > 100) {
      this.progressBar.classList.add('over-budget');
    } else {
      this.progressBar.classList.remove('over-budget');
    }
  }
}

// CommonJS Exports for Node.js Testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { FinancialController };
}
