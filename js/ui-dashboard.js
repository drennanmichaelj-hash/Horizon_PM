/**
 * Horizon PM Performance Dashboards Controller (HTML5 Canvas Charts)
 */

class DashboardController {
  constructor(app) {
    this.app = app;
    this.initElements();
  }

  initElements() {
    this.lblTasksCount = document.getElementById('dash-kpi-tasks-count');
    this.lblMilestonesCount = document.getElementById('dash-kpi-milestones-count');
    this.lblSlippage = document.getElementById('dash-kpi-slippage');
    this.lblCostVariance = document.getElementById('dash-kpi-cost-variance');
    this.lblVariancePerc = document.getElementById('dash-kpi-variance-perc');
    this.lblCriticalPath = document.getElementById('dash-kpi-critical-path');
    this.slippageList = document.getElementById('dashboard-slippage-list');

    // Canvases
    this.canvasBurndown = document.getElementById('canvas-burndown');
    this.canvasWorkload = document.getElementById('canvas-workload');
    this.canvasCosts = document.getElementById('canvas-costs');
  }

  render() {
    const tasks = this.app.state.tasks;
    const resources = this.app.state.resources;

    // 1. Render KPIs
    this.renderKPIs(tasks, resources);

    // 2. Render Slippage List
    this.renderSlippageList(tasks);

    // 3. Draw HTML5 Canvas Charts
    this.drawBurndownChart(tasks);
    this.drawWorkloadChart(tasks, resources);
    this.drawCostsChart(tasks, resources);
  }

  renderKPIs(tasks, resources) {
    const tasksCount = tasks.length;
    const milestonesCount = tasks.filter(t => t.duration === 0).length;

    // Calculate slippage compared to baseline in days
    let totalSlippage = 0;
    tasks.forEach(t => {
      if (t.baseline) {
        const actualEnd = parseDate(t.end);
        const baselineEnd = parseDate(t.baseline.end);
        const slip = diffDays(actualEnd, baselineEnd);
        if (slip > 0) {
          totalSlippage += slip;
        }
      }
    });

    // Calculate cost metrics
    let totalBaseline = 0;
    let totalActual = 0;
    tasks.forEach(t => {
      const costs = calculateTaskCosts(t, resources);
      const base = t.baseline ? (t.baseline.cost || costs.totalPlannedCost) : costs.totalPlannedCost;
      totalBaseline += base;
      totalActual += costs.actualCost;
    });
    
    const budgetVariance = totalActual - totalBaseline;
    const overrunPerc = totalBaseline > 0 ? (budgetVariance / totalBaseline) * 100 : 0;

    // Count critical tasks
    const criticalCount = tasks.filter(t => t.critical).length;

    // Update labels
    this.lblTasksCount.textContent = tasksCount;
    this.lblMilestonesCount.textContent = `${milestonesCount} Milestones`;
    this.lblSlippage.textContent = `${totalSlippage} day${totalSlippage !== 1 ? 's' : ''}`;
    
    const varPrefix = budgetVariance > 0 ? '+' : '';
    this.lblCostVariance.textContent = `${varPrefix}$${budgetVariance.toFixed(2)}`;
    if (budgetVariance > 0) {
      this.lblCostVariance.className = 'kpi-val text-red';
    } else {
      this.lblCostVariance.className = 'kpi-val';
    }
    this.lblVariancePerc.textContent = `${overrunPerc.toFixed(1)}% variance`;

    this.lblCriticalPath.textContent = criticalCount;
  }

  renderSlippageList(tasks) {
    this.slippageList.innerHTML = '';
    
    const slippedTasks = tasks.map(task => {
      if (!task.baseline) return null;
      const actualEnd = parseDate(task.end);
      const baselineEnd = parseDate(task.baseline.end);
      const delay = diffDays(actualEnd, baselineEnd);
      return { task, delay };
    }).filter(item => item !== null && item.delay > 0);

    if (slippedTasks.length === 0) {
      this.slippageList.innerHTML = '<li class="slippage-item" style="color: var(--text-muted); font-size: 12px; justify-content: center;">No tasks are delayed. Schedule is healthy.</li>';
      return;
    }

    slippedTasks.forEach(item => {
      const li = document.createElement('li');
      li.className = 'slippage-item';
      li.innerHTML = `
        <span class="slippage-task-name">${item.task.name}</span>
        <span class="slippage-delay-badge">${item.delay}d late</span>
      `;
      this.slippageList.appendChild(li);
    });
  }

  // --- Canvas Drawings ---

  clearCanvas(canvas, ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Draw background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  drawBurndownChart(tasks) {
    const ctx = this.canvasBurndown.getContext('2d');
    const width = this.canvasBurndown.width;
    const height = this.canvasBurndown.height;
    this.clearCanvas(this.canvasBurndown, ctx);

    // Margins
    const margin = { top: 20, right: 30, bottom: 30, left: 40 };
    const plotWidth = width - margin.left - margin.right;
    const plotHeight = height - margin.top - margin.bottom;

    // Sprints dates aggregation
    const sprints = this.app.state.sprints || [];
    if (sprints.length === 0) {
      this.drawEmptyMessage(ctx, width, height, 'No sprints defined for burndown.');
      return;
    }

    // X-axis steps: Start of project, then end of each sprint
    const dataPoints = ['Start'];
    sprints.forEach(s => dataPoints.push(s.name.split(' ')[0] + ' ' + s.name.split(' ').slice(-1)));

    // Calculate total planned duration
    let totalPlannedDuration = 0;
    tasks.forEach(t => {
      totalPlannedDuration += t.duration;
    });

    if (totalPlannedDuration === 0) totalPlannedDuration = 10;

    // Remaining duration points
    const idealBurn = [totalPlannedDuration];
    const actualBurn = [totalPlannedDuration];

    let remainingIdeal = totalPlannedDuration;
    let remainingActual = totalPlannedDuration;

    sprints.forEach((sprint, sIdx) => {
      const sprintTasks = tasks.filter(t => t.sprint === sprint.id);
      let sprintTotalDuration = 0;
      let sprintCompletedDuration = 0;

      sprintTasks.forEach(t => {
        sprintTotalDuration += t.duration;
        sprintCompletedDuration += t.duration * (t.progress / 100);
      });

      // Ideal: burn down proportionally
      const idealFraction = 1 / sprints.length;
      remainingIdeal = Math.max(0, remainingIdeal - (totalPlannedDuration * idealFraction));
      idealBurn.push(remainingIdeal);

      // Actual: burn down based on progress
      remainingActual = Math.max(0, remainingActual - sprintCompletedDuration);
      actualBurn.push(remainingActual);
    });

    const maxVal = totalPlannedDuration;

    // Draw grid lines and labels
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.fillStyle = '#64748b';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    // Y-axis ticks
    const numYTicks = 5;
    for (let i = 0; i <= numYTicks; i++) {
      const val = (maxVal * i) / numYTicks;
      const y = margin.top + plotHeight - (plotHeight * i) / numYTicks;
      
      // Line
      ctx.beginPath();
      ctx.moveTo(margin.left, y);
      ctx.lineTo(width - margin.right, y);
      ctx.stroke();

      // Text
      ctx.fillText(Math.round(val) + 'd', margin.left - 6, y);
    }

    // X-axis labels
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const numXPoints = dataPoints.length;
    
    dataPoints.forEach((label, i) => {
      const x = margin.left + (plotWidth * i) / (numXPoints - 1);
      
      // vertical line
      ctx.beginPath();
      ctx.moveTo(x, margin.top);
      ctx.lineTo(x, margin.top + plotHeight);
      ctx.stroke();

      ctx.fillText(label, x, margin.top + plotHeight + 6);
    });

    // Draw Ideal Burn Line (Dashed Slate)
    ctx.beginPath();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    idealBurn.forEach((val, i) => {
      const x = margin.left + (plotWidth * i) / (numXPoints - 1);
      const y = margin.top + plotHeight - (plotHeight * val) / maxVal;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.setLineDash([]); // Reset dash

    // Draw Actual Burn Line (Solid Indigo)
    ctx.beginPath();
    ctx.strokeStyle = '#6366f1';
    ctx.lineWidth = 3;
    actualBurn.forEach((val, i) => {
      const x = margin.left + (plotWidth * i) / (numXPoints - 1);
      const y = margin.top + plotHeight - (plotHeight * val) / maxVal;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);

      // Draw dot
      ctx.fillStyle = '#6366f1';
      const ctxDot = ctx;
      ctxDot.beginPath();
      ctxDot.arc(x, y, 4, 0, Math.PI * 2);
      ctxDot.fill();
    });
    ctx.stroke();

    // Draw Legend
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#475569';
    ctx.font = '11px sans-serif';

    // Ideal
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(width - 150, margin.top);
    ctx.lineTo(width - 130, margin.top);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillText('Ideal Burn', width - 120, margin.top);

    // Actual
    ctx.strokeStyle = '#6366f1';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(width - 150, margin.top + 16);
    ctx.lineTo(width - 130, margin.top + 16);
    ctx.stroke();
    ctx.fillText('Actual Burn', width - 120, margin.top + 16);
  }

  drawWorkloadChart(tasks, resources) {
    const ctx = this.canvasWorkload.getContext('2d');
    const width = this.canvasWorkload.width;
    const height = this.canvasWorkload.height;
    this.clearCanvas(this.canvasWorkload, ctx);

    if (resources.length === 0) {
      this.drawEmptyMessage(ctx, width, height, 'No team resources configured.');
      return;
    }

    const margin = { top: 20, right: 20, bottom: 40, left: 40 };
    const plotWidth = width - margin.left - margin.right;
    const plotHeight = height - margin.top - margin.bottom;

    // Run over-allocation analysis to flag resources
    const overAllocationsMap = analyzeResourceAllocations(tasks, resources);

    // Calculate workload hours per resource
    const workloads = resources.map(res => {
      let hours = 0;
      tasks.forEach(t => {
        if (t.assignees && t.assignees.includes(res.id)) {
          hours += t.duration * 8; // Assume 8 hrs/day allocation
        }
      });
      const isOver = overAllocationsMap.get(res.id)?.size > 0;
      return { name: res.name.split(' ')[0], hours, isOver };
    });

    let maxHours = Math.max(...workloads.map(w => w.hours));
    if (maxHours === 0) maxHours = 40;
    maxHours = Math.ceil(maxHours / 10) * 10; // Round up to nearest 10

    // Y Axis
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.fillStyle = '#64748b';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    const numTicks = 4;
    for (let i = 0; i <= numTicks; i++) {
      const val = (maxHours * i) / numTicks;
      const y = margin.top + plotHeight - (plotHeight * i) / numTicks;
      ctx.beginPath();
      ctx.moveTo(margin.left, y);
      ctx.lineTo(width - margin.right, y);
      ctx.stroke();
      ctx.fillText(Math.round(val) + 'h', margin.left - 6, y);
    }

    // Draw bars
    const barWidth = Math.min(45, (plotWidth / workloads.length) * 0.6);
    const spacing = (plotWidth / workloads.length);
    
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    workloads.forEach((w, i) => {
      const x = margin.left + (spacing * i) + (spacing - barWidth) / 2;
      const barHeightVal = (plotHeight * w.hours) / maxHours;
      const y = margin.top + plotHeight - barHeightVal;

      // Color selection
      ctx.fillStyle = w.isOver ? 'var(--warning)' : 'var(--primary)';
      ctx.fillRect(x, y, barWidth, barHeightVal);

      // Value label on top of bar
      if (w.hours > 0) {
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 9px sans-serif';
        ctx.textBaseline = 'bottom';
        ctx.fillText(w.hours + 'h', x + barWidth / 2, y - 2);
      }

      // X Label
      ctx.fillStyle = '#64748b';
      ctx.font = '10px sans-serif';
      ctx.textBaseline = 'top';
      ctx.fillText(w.name, x + barWidth / 2, margin.top + plotHeight + 6);
    });
  }

  drawCostsChart(tasks, resources) {
    const ctx = this.canvasCosts.getContext('2d');
    const width = this.canvasCosts.width;
    const height = this.canvasCosts.height;
    this.clearCanvas(this.canvasCosts, ctx);

    const margin = { top: 30, right: 20, bottom: 30, left: 55 };
    const plotWidth = width - margin.left - margin.right;
    const plotHeight = height - margin.top - margin.bottom;

    // Aggregate baseline cost vs actual cost
    let totalBaseline = 0;
    let totalActual = 0;

    tasks.forEach(t => {
      const costs = calculateTaskCosts(t, resources);
      totalBaseline += t.baseline ? (t.baseline.cost || costs.totalPlannedCost) : costs.totalPlannedCost;
      totalActual += costs.actualCost;
    });

    const maxVal = Math.max(totalBaseline, totalActual) * 1.15 || 1000;

    // Y Axis lines
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.fillStyle = '#64748b';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    const numTicks = 4;
    for (let i = 0; i <= numTicks; i++) {
      const val = (maxVal * i) / numTicks;
      const y = margin.top + plotHeight - (plotHeight * i) / numTicks;
      ctx.beginPath();
      ctx.moveTo(margin.left, y);
      ctx.lineTo(width - margin.right, y);
      ctx.stroke();
      ctx.fillText('$' + Math.round(val), margin.left - 6, y);
    }

    // Grouped Bars
    const groupWidth = plotWidth * 0.5;
    const barWidth = groupWidth * 0.35;
    
    // Group X coordinates center
    const centerX = margin.left + plotWidth / 2;
    const xBase = centerX - groupWidth / 2;

    // Draw Baseline bar (Slate blue)
    const baseHeight = (plotHeight * totalBaseline) / maxVal;
    const baseBarsY = margin.top + plotHeight - baseHeight;
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(xBase, baseBarsY, barWidth, baseHeight);
    
    // Text labels above baseline bar
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('$' + totalBaseline.toFixed(0), xBase + barWidth/2, baseBarsY - 2);

    // Draw Actual bar
    const actualHeight = (plotHeight * totalActual) / maxVal;
    const actualBarsY = margin.top + plotHeight - actualHeight;
    ctx.fillStyle = totalActual > totalBaseline ? 'var(--danger)' : 'var(--success)';
    const xActual = xBase + barWidth + 16;
    ctx.fillRect(xActual, actualBarsY, barWidth, actualHeight);
    
    // Text labels above actual bar
    ctx.fillText('$' + totalActual.toFixed(0), xActual + barWidth/2, actualBarsY - 2);

    // Bottom labels
    ctx.fillStyle = '#64748b';
    ctx.font = '11px sans-serif';
    ctx.textBaseline = 'top';
    ctx.fillText('Planned Budget', xBase + barWidth / 2, margin.top + plotHeight + 6);
    ctx.fillText('Actual Costs', xActual + barWidth / 2, margin.top + plotHeight + 6);

    // Legend info
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    if (totalActual > totalBaseline) {
      ctx.fillStyle = 'var(--danger)';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText('⚠️ Over Budget!', width - 20, margin.top - 12);
    } else if (totalActual < totalBaseline && totalActual > 0) {
      ctx.fillStyle = 'var(--success)';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText('✓ Under Budget', width - 20, margin.top - 12);
    }
  }

  drawEmptyMessage(ctx, width, height, text) {
    ctx.fillStyle = '#94a3b8';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, width / 2, height / 2);
  }
}

// CommonJS Exports for Node.js Testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { DashboardController };
}
