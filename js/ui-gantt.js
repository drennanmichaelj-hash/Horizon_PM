/**
 * Horizon PM Gantt Chart View Controller
 */
class GanttChartController {
  constructor(app) {
    this.app = app;
    this.zoomLevel = 'weeks'; // 'days', 'weeks', 'months'
    this.cellWidth = 60;      // Pixel width per zoom unit
    this.rowHeight = 44;      // Row height in pixels (aligns with CSS)
    this.headerHeight = 44;   // SVG header row height
    this.minTimelineDate = null;
    this.maxTimelineDate = null;
    this.daysCount = 0;
    
    // Drag-and-drop state
    this.draggedTask = null;
    this.dragMode = null; // 'shift' or 'resize'
    this.startX = 0;
    this.startVal = 0; // original start date or duration
    this.dragTooltip = null;

    this.initElements();
    this.initEvents();
  }

  initElements() {
    this.tableBody = document.getElementById('gantt-table-body');
    this.svg = document.getElementById('gantt-svg');
    this.gridHeader = document.getElementById('gantt-grid-header');
    this.gridLines = document.getElementById('gantt-grid-lines');
    this.baselineBars = document.getElementById('gantt-baseline-bars');
    this.dependencyLines = document.getElementById('gantt-dependency-lines');
    this.taskBars = document.getElementById('gantt-task-bars');
    this.timelineContainer = document.getElementById('gantt-timeline-container');
    this.tablePane = document.getElementById('gantt-table-pane');
    this.divider = document.getElementById('gantt-divider');
    this.chkCritical = document.getElementById('chk-critical-path');
    this.chkBaseline = document.getElementById('chk-show-baseline');
  }

  initEvents() {
    // Zoom buttons
    document.getElementById('btn-zoom-days').addEventListener('click', () => this.setZoom('days'));
    document.getElementById('btn-zoom-weeks').addEventListener('click', () => this.setZoom('weeks'));
    document.getElementById('btn-zoom-months').addEventListener('click', () => this.setZoom('months'));

    // Toggles
    this.chkCritical.addEventListener('change', () => this.render());
    this.chkBaseline.addEventListener('change', () => this.render());

    // SVG mouse events for drag-and-drop
    this.svg.addEventListener('mousemove', (e) => this.handleDragMove(e));
    window.addEventListener('mouseup', () => this.handleDragEnd());

    // Resizable split pane divider
    let isResizing = false;
    this.divider.addEventListener('mousedown', (e) => {
      isResizing = true;
      document.body.style.cursor = 'col-resize';
      e.preventDefault();
    });

    window.addEventListener('mousemove', (e) => {
      if (!isResizing) return;
      const appRect = document.querySelector('.gantt-workspace').getBoundingClientRect();
      const newWidth = e.clientX - appRect.left;
      if (newWidth > 250 && newWidth < 1000) {
        this.tablePane.style.width = `${newWidth}px`;
      }
    });

    window.addEventListener('mouseup', () => {
      if (isResizing) {
        isResizing = false;
        document.body.style.cursor = '';
      }
    });
  }

  setZoom(level) {
    this.zoomLevel = level;
    document.getElementById('btn-zoom-days').classList.remove('active');
    document.getElementById('btn-zoom-weeks').classList.remove('active');
    document.getElementById('btn-zoom-months').classList.remove('active');
    document.getElementById(`btn-zoom-${level}`).classList.add('active');
    this.render();
  }

  calculateTimelineBoundaries() {
    const tasks = this.app.state.tasks;
    if (tasks.length === 0) {
      this.minTimelineDate = new Date();
      this.maxTimelineDate = addDays(this.minTimelineDate, 30);
      return;
    }

    let minDate = null;
    let maxDate = null;

    tasks.forEach(t => {
      const s = parseDate(t.start);
      const e = parseDate(t.end);
      const bs = t.baseline ? parseDate(t.baseline.start) : s;
      const be = t.baseline ? parseDate(t.baseline.end) : e;

      const currentMin = s < bs ? s : bs;
      const currentMax = e > be ? e : be;

      if (!minDate || currentMin < minDate) minDate = currentMin;
      if (!maxDate || currentMax > maxDate) maxDate = currentMax;
    });

    // Buffer: subtract 3 days from min, add 7 days to max
    this.minTimelineDate = addDays(minDate, -3);
    this.maxTimelineDate = addDays(maxDate, 10);
    this.daysCount = diffDays(this.maxTimelineDate, this.minTimelineDate);
  }

  // Converts a date to an X coordinate on the SVG
  getXCoordinate(date) {
    const daysOffset = diffDays(date, this.minTimelineDate);
    if (this.zoomLevel === 'days') {
      this.cellWidth = 32;
      return daysOffset * this.cellWidth;
    } else if (this.zoomLevel === 'weeks') {
      this.cellWidth = 60;
      return (daysOffset / 7) * this.cellWidth;
    } else { // months
      this.cellWidth = 120;
      return (daysOffset / 30.4) * this.cellWidth;
    }
  }

  // Converts an X coordinate back to a Date
  getDateFromX(x) {
    let daysOffset = 0;
    if (this.zoomLevel === 'days') {
      daysOffset = x / this.cellWidth;
    } else if (this.zoomLevel === 'weeks') {
      daysOffset = (x / this.cellWidth) * 7;
    } else { // months
      daysOffset = (x / this.cellWidth) * 30.4;
    }
    return addDays(this.minTimelineDate, Math.round(daysOffset));
  }

  render() {
    this.calculateTimelineBoundaries();
    this.renderTable();
    this.renderSVG();
  }

  renderTable() {
    this.tableBody.innerHTML = '';
    const tasks = this.app.state.tasks;
    const resources = this.app.state.resources;
    const customFields = this.app.state.customFields || [];

    // Dynamically append custom columns in the table header
    const tableHeaderRow = document.querySelector('#gantt-table thead tr');
    // Remove existing custom headers first
    const headersToRemove = tableHeaderRow.querySelectorAll('.custom-hdr-col');
    headersToRemove.forEach(h => h.remove());

    const actionsHeader = tableHeaderRow.querySelector('.actions-col');
    customFields.forEach(cf => {
      const th = document.createElement('th');
      th.className = 'custom-hdr-col';
      th.textContent = cf.title;
      th.style.width = cf.type === 'formula' ? '120px' : '90px';
      tableHeaderRow.insertBefore(th, actionsHeader);
    });

    tasks.forEach((task, index) => {
      const tr = document.createElement('tr');
      if (this.chkCritical.checked && task.critical) {
        tr.className = 'critical-row';
      }

      // WBS
      const wbsTd = document.createElement('td');
      wbsTd.textContent = index + 1;
      tr.appendChild(wbsTd);

      // Name
      const nameTd = document.createElement('td');
      const nameInput = document.createElement('input');
      nameInput.type = 'text';
      nameInput.className = 'cell-input';
      nameInput.value = task.name;
      nameInput.addEventListener('change', (e) => {
        task.name = e.target.value;
        this.app.saveAndRefresh();
      });
      nameTd.appendChild(nameInput);
      tr.appendChild(nameTd);

      // Start Date
      const startTd = document.createElement('td');
      const startInput = document.createElement('input');
      startInput.type = 'date';
      startInput.className = 'cell-input';
      startInput.value = task.start;
      startInput.addEventListener('change', (e) => {
        task.start = e.target.value;
        this.app.rescheduleAndRefresh();
      });
      startTd.appendChild(startInput);
      tr.appendChild(startTd);

      // Finish Date (disabled, scheduled by start & duration)
      const finishTd = document.createElement('td');
      const finishInput = document.createElement('input');
      finishInput.type = 'date';
      finishInput.className = 'cell-input';
      finishInput.value = task.end;
      finishInput.disabled = true;
      finishTd.appendChild(finishInput);
      tr.appendChild(finishTd);

      // Duration
      const durTd = document.createElement('td');
      const durInput = document.createElement('input');
      durInput.type = 'number';
      durInput.className = 'cell-input';
      durInput.value = task.duration;
      durInput.min = '0';
      durInput.addEventListener('change', (e) => {
        task.duration = parseInt(e.target.value, 10) || 0;
        this.app.rescheduleAndRefresh();
      });
      durTd.appendChild(durInput);
      tr.appendChild(durTd);

      // Predecessors
      const predTd = document.createElement('td');
      const predInput = document.createElement('input');
      predInput.type = 'text';
      predInput.className = 'cell-input';
      predInput.value = task.predecessors || '';
      predInput.placeholder = '-';
      predInput.addEventListener('change', (e) => {
        task.predecessors = e.target.value;
        this.app.rescheduleAndRefresh();
      });
      predTd.appendChild(predInput);
      tr.appendChild(predTd);

      // Assignees
      const resTd = document.createElement('td');
      const selectRes = document.createElement('select');
      selectRes.className = 'cell-input';
      selectRes.multiple = true;
      selectRes.style.height = '30px';
      
      resources.forEach(r => {
        const opt = document.createElement('option');
        opt.value = r.id;
        opt.textContent = r.name;
        if (task.assignees && task.assignees.includes(r.id)) {
          opt.selected = true;
        }
        selectRes.appendChild(opt);
      });
      
      // Let's make it a simple single-select dropdown or text representation for grid compactness
      const resTextDiv = document.createElement('div');
      resTextDiv.className = 'cell-input';
      resTextDiv.style.lineHeight = '30px';
      resTextDiv.style.overflow = 'hidden';
      resTextDiv.style.textOverflow = 'ellipsis';
      const assignedNames = (task.assignees || []).map(id => {
        const found = resources.find(r => r.id === id);
        return found ? found.name.split(' ')[0] : '';
      }).filter(n => n !== '').join(', ');
      resTextDiv.textContent = assignedNames || 'Unassigned';
      resTextDiv.title = 'Double-click row to edit assignees';
      resTd.appendChild(resTextDiv);
      tr.appendChild(resTd);

      // Progress % Complete
      const progTd = document.createElement('td');
      const progInput = document.createElement('input');
      progInput.type = 'number';
      progInput.className = 'cell-input';
      progInput.min = '0';
      progInput.max = '100';
      progInput.value = task.progress;
      progInput.addEventListener('change', (e) => {
        task.progress = Math.min(100, Math.max(0, parseInt(e.target.value, 10) || 0));
        // Sync Kanban Done status if 100%
        if (task.progress === 100) {
          task.kanbanStatus = 'done';
        } else if (task.progress > 0 && task.kanbanStatus === 'todo') {
          task.kanbanStatus = 'progress';
        }
        this.app.saveAndRefresh();
      });
      progTd.appendChild(progInput);
      tr.appendChild(progTd);

      // Custom Columns evaluations
      const costData = calculateTaskCosts(task, resources);
      customFields.forEach(cf => {
        const td = document.createElement('td');
        td.style.verticalAlign = 'middle';
        
        let displayVal = '';
        let indicator = null;

        if (cf.type === 'formula') {
          const val = evaluateFormula(cf.formula, task, costData, customFields);
          displayVal = typeof val === 'number' ? val.toFixed(1) : val;
          indicator = getGraphicalIndicator(val, cf.indicatorRules);
        } else {
          // Plain custom text/number field
          const val = task.customFields ? task.customFields[cf.title] : '';
          displayVal = val !== undefined ? val : '';
        }

        // Render cell contents
        const wrapper = document.createElement('div');
        wrapper.style.display = 'flex';
        wrapper.style.alignItems = 'center';
        
        if (indicator) {
          const dot = document.createElement('span');
          dot.className = `indicator-dot ${indicator}`;
          wrapper.appendChild(dot);
        }

        if (cf.type === 'formula') {
          const txt = document.createElement('span');
          txt.textContent = displayVal;
          wrapper.appendChild(txt);
        } else {
          // Editable plain custom field
          const inp = document.createElement('input');
          inp.type = 'text';
          inp.className = 'cell-input';
          inp.value = displayVal;
          inp.addEventListener('change', (e) => {
            if (!task.customFields) task.customFields = {};
            task.customFields[cf.title] = e.target.value;
            this.app.saveAndRefresh();
          });
          wrapper.appendChild(inp);
        }

        td.appendChild(wrapper);
        tr.appendChild(td);
      });

      // Actions Column
      const actTd = document.createElement('td');
      actTd.style.textAlign = 'center';
      
      const editBtn = document.createElement('button');
      editBtn.className = 'btn btn-secondary btn-sm';
      editBtn.style.padding = '2px 6px';
      editBtn.style.marginRight = '4px';
      editBtn.innerHTML = '⚙️';
      editBtn.title = 'Edit detailed settings';
      editBtn.addEventListener('click', () => this.app.showTaskEditModal(task.id));
      actTd.appendChild(editBtn);

      const delBtn = document.createElement('button');
      delBtn.className = 'btn btn-secondary btn-sm';
      delBtn.style.padding = '2px 6px';
      delBtn.innerHTML = '🗑️';
      delBtn.title = 'Delete Task';
      delBtn.addEventListener('click', () => {
        if (confirm(`Delete task "${task.name}"?`)) {
          this.app.deleteTask(task.id);
        }
      });
      actTd.appendChild(delBtn);

      tr.appendChild(actTd);
      this.tableBody.appendChild(tr);
    });
  }

  renderSVG() {
    const tasks = this.app.state.tasks;
    const totalWidth = this.getXCoordinate(this.maxTimelineDate);
    const totalHeight = Math.max(300, (tasks.length * this.rowHeight) + this.headerHeight + 50);

    this.svg.setAttribute('width', totalWidth);
    this.svg.setAttribute('height', totalHeight);

    this.gridHeader.innerHTML = '';
    this.gridLines.innerHTML = '';
    this.baselineBars.innerHTML = '';
    this.dependencyLines.innerHTML = '';
    this.taskBars.innerHTML = '';

    this.renderSVGDefs();
    this.renderSVGGrid(totalWidth, totalHeight);
    
    if (this.chkBaseline.checked) {
      this.renderSVGBaselines();
    }
    
    this.renderSVGTaskBars();
    this.renderSVGDependencies();
  }

  renderSVGDefs() {
    // Standard arrow markers for dependency lines
    let defs = this.svg.querySelector('defs');
    if (!defs) {
      defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
      this.svg.appendChild(defs);
    }
    defs.innerHTML = `
      <marker id="arrow" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#475569" />
      </marker>
      <marker id="arrow-critical" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#ef4444" />
      </marker>
    `;
  }

  renderSVGGrid(totalWidth, totalHeight) {
    const gridColor = '#e2e8f0';
    
    // Draw horizontal rows
    const numRows = this.app.state.tasks.length;
    for (let i = 0; i <= numRows; i++) {
      const y = this.headerHeight + (i * this.rowHeight);
      
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', 0);
      line.setAttribute('y1', y);
      line.setAttribute('x2', totalWidth);
      line.setAttribute('y2', y);
      line.setAttribute('stroke', gridColor);
      line.setAttribute('stroke-width', '1');
      this.gridLines.appendChild(line);
    }

    // Draw vertical columns based on zoom level
    const startDate = new Date(this.minTimelineDate);
    const endDate = new Date(this.maxTimelineDate);
    let curr = new Date(startDate);
    
    if (this.zoomLevel === 'days') {
      while (curr <= endDate) {
        const x = this.getXCoordinate(curr);
        const day = curr.getDay();
        const isWeekend = (day === 0 || day === 6);

        // Highlight weekend block
        if (isWeekend) {
          const weekendRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
          weekendRect.setAttribute('x', x);
          weekendRect.setAttribute('y', this.headerHeight);
          weekendRect.setAttribute('width', this.cellWidth);
          weekendRect.setAttribute('height', totalHeight - this.headerHeight);
          weekendRect.setAttribute('class', 'gantt-grid-line-weekend');
          this.gridLines.appendChild(weekendRect);
        }

        // Draw vertical grid line
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', x);
        line.setAttribute('y1', 0);
        line.setAttribute('x2', x);
        line.setAttribute('y2', totalHeight);
        line.setAttribute('stroke', gridColor);
        line.setAttribute('stroke-width', '1');
        this.gridLines.appendChild(line);

        // Render header cell
        const hdrRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        hdrRect.setAttribute('x', x);
        hdrRect.setAttribute('y', 0);
        hdrRect.setAttribute('width', this.cellWidth);
        hdrRect.setAttribute('height', this.headerHeight);
        hdrRect.setAttribute('class', 'gantt-grid-header-cell');
        this.gridHeader.appendChild(hdrRect);

        const hdrText = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        hdrText.setAttribute('x', x + (this.cellWidth / 2));
        hdrText.setAttribute('y', this.headerHeight / 2);
        hdrText.setAttribute('class', 'gantt-grid-header-text');
        
        // Single digit day number
        hdrText.textContent = curr.getDate();
        this.gridHeader.appendChild(hdrText);

        curr = addDays(curr, 1);
      }
    } else if (this.zoomLevel === 'weeks') {
      // Normalize curr to previous Sunday to align weeks
      const day = curr.getDay();
      curr = addDays(curr, -day);

      while (curr <= endDate) {
        const x = this.getXCoordinate(curr);

        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', x);
        line.setAttribute('y1', 0);
        line.setAttribute('x2', x);
        line.setAttribute('y2', totalHeight);
        line.setAttribute('stroke', gridColor);
        line.setAttribute('stroke-width', '1');
        this.gridLines.appendChild(line);

        const hdrRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        hdrRect.setAttribute('x', x);
        hdrRect.setAttribute('y', 0);
        hdrRect.setAttribute('width', this.cellWidth);
        hdrRect.setAttribute('height', this.headerHeight);
        hdrRect.setAttribute('class', 'gantt-grid-header-cell');
        this.gridHeader.appendChild(hdrRect);

        const hdrText = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        hdrText.setAttribute('x', x + (this.cellWidth / 2));
        hdrText.setAttribute('y', this.headerHeight / 2);
        hdrText.setAttribute('class', 'gantt-grid-header-text');
        
        // Format: "MM/DD"
        const formatted = `${curr.getMonth() + 1}/${curr.getDate()}`;
        hdrText.textContent = formatted;
        this.gridHeader.appendChild(hdrText);

        curr = addDays(curr, 7);
      }
    } else { // months
      // Normalize curr to start of month
      curr.setDate(1);
      while (curr <= endDate) {
        const x = this.getXCoordinate(curr);

        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', x);
        line.setAttribute('y1', 0);
        line.setAttribute('x2', x);
        line.setAttribute('y2', totalHeight);
        line.setAttribute('stroke', gridColor);
        line.setAttribute('stroke-width', '1');
        this.gridLines.appendChild(line);

        const hdrRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        hdrRect.setAttribute('x', x);
        hdrRect.setAttribute('y', 0);
        hdrRect.setAttribute('width', this.cellWidth);
        hdrRect.setAttribute('height', this.headerHeight);
        hdrRect.setAttribute('class', 'gantt-grid-header-cell');
        this.gridHeader.appendChild(hdrRect);

        const hdrText = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        hdrText.setAttribute('x', x + (this.cellWidth / 2));
        hdrText.setAttribute('y', this.headerHeight / 2);
        hdrText.setAttribute('class', 'gantt-grid-header-text');
        
        // Format: "Jan 26"
        const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        hdrText.textContent = `${monthNames[curr.getMonth()]} ${String(curr.getFullYear()).slice(-2)}`;
        this.gridHeader.appendChild(hdrText);

        curr.setMonth(curr.getMonth() + 1);
      }
    }
  }

  renderSVGBaselines() {
    const tasks = this.app.state.tasks;
    tasks.forEach((task, index) => {
      if (!task.baseline) return;

      const y = this.headerHeight + (index * this.rowHeight) + 26; // position lower inside the row
      const xStart = this.getXCoordinate(parseDate(task.baseline.start));
      const xEnd = this.getXCoordinate(parseDate(task.baseline.end));
      const width = xEnd - xStart;

      if (width <= 0) return;

      const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rect.setAttribute('x', xStart);
      rect.setAttribute('y', y);
      rect.setAttribute('width', width);
      rect.setAttribute('height', '8');
      rect.setAttribute('class', 'gantt-baseline-rect');
      
      const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
      title.textContent = `Baseline Schedule: ${task.baseline.start} to ${task.baseline.end}`;
      rect.appendChild(title);

      this.baselineBars.appendChild(rect);
    });
  }

  renderSVGTaskBars() {
    const tasks = this.app.state.tasks;
    const resources = this.app.state.resources;

    tasks.forEach((task, index) => {
      const y = this.headerHeight + (index * this.rowHeight) + 8; // Offset inside row
      const xStart = this.getXCoordinate(parseDate(task.start));
      const xEnd = this.getXCoordinate(parseDate(task.end));
      const width = xEnd - xStart;

      const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      group.setAttribute('class', 'gantt-bar-group');
      group.setAttribute('data-task-id', task.id);

      // Double-click task bar to open details modal
      group.addEventListener('dblclick', () => this.app.showTaskEditModal(task.id));

      if (task.duration === 0) {
        // Render Milestone (Diamond shape)
        const size = 12;
        const cx = xStart;
        const cy = y + 10;
        const points = `${cx},${cy - size} ${cx + size},${cy} ${cx},${cy + size} ${cx - size},${cy}`;

        const polygon = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
        polygon.setAttribute('points', points);
        
        let mClass = 'gantt-bar-milestone';
        if (this.chkCritical.checked && task.critical) mClass += ' critical';
        polygon.setAttribute('class', mClass);

        const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
        title.textContent = `Milestone: ${task.name}\nDate: ${task.start}`;
        polygon.appendChild(title);
        group.appendChild(polygon);

        // Bind mousedown for milestone shift dragging
        polygon.addEventListener('mousedown', (e) => this.handleDragStart(e, task, 'shift'));
      } else {
        // Render Standard Task Bar
        const barHeight = 16;
        
        // Background fill (Primary or Critical Red)
        const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        rect.setAttribute('x', xStart);
        rect.setAttribute('y', y);
        rect.setAttribute('width', width);
        rect.setAttribute('height', barHeight);
        
        let barClass = 'gantt-bar-rect';
        if (this.chkCritical.checked && task.critical) barClass += ' critical';
        rect.setAttribute('class', barClass);
        
        const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
        title.textContent = `Task: ${task.name}\nStart: ${task.start}\nFinish: ${task.end}\nDuration: ${task.duration} days\nProgress: ${task.progress}%`;
        rect.appendChild(title);
        group.appendChild(rect);

        // Progress fill Overlay (Soft Green)
        if (task.progress > 0) {
          const progWidth = width * (task.progress / 100);
          const progRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
          progRect.setAttribute('x', xStart);
          progRect.setAttribute('y', y);
          progRect.setAttribute('width', progWidth);
          progRect.setAttribute('height', barHeight);
          progRect.setAttribute('class', 'gantt-bar-progress');
          group.appendChild(progRect);
        }

        // Render right-side resize handle
        const handleWidth = 6;
        const resizeHandle = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        resizeHandle.setAttribute('x', xEnd - handleWidth);
        resizeHandle.setAttribute('y', y);
        resizeHandle.setAttribute('width', handleWidth);
        resizeHandle.setAttribute('height', barHeight);
        resizeHandle.setAttribute('class', 'gantt-drag-handle');
        group.appendChild(resizeHandle);

        // Bind mousedown for dragging
        rect.addEventListener('mousedown', (e) => this.handleDragStart(e, task, 'shift'));
        resizeHandle.addEventListener('mousedown', (e) => this.handleDragStart(e, task, 'resize'));
      }

      // Render Task name labels next to the bar
      const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      label.setAttribute('x', xEnd + 8);
      label.setAttribute('y', y + 10);
      label.setAttribute('class', 'gantt-bar-text');

      const assignedStr = (task.assignees || []).map(id => {
        const found = resources.find(r => r.id === id);
        return found ? found.name.split(' ')[0] : '';
      }).filter(n => n !== '').join(', ');

      label.textContent = `${task.name} ${assignedStr ? `[${assignedStr}]` : ''}`;
      group.appendChild(label);

      this.taskBars.appendChild(group);
    });
  }

  renderSVGDependencies() {
    const tasks = this.app.state.tasks;
    const taskMap = new Map(tasks.map(t => [t.id, t]));

    tasks.forEach((task, index) => {
      const preds = parsePredecessors(task.predecessors);
      preds.forEach(pred => {
        const predTask = taskMap.get(pred.id);
        if (!predTask) return;

        const predIndex = tasks.findIndex(t => t.id === predTask.id);
        if (predIndex === -1) return;

        // Coordinates calculations
        const yPred = this.headerHeight + (predIndex * this.rowHeight) + 16; // vertical center of predecessor bar
        const yTask = this.headerHeight + (index * this.rowHeight) + 16;     // vertical center of successor bar

        const xStartPred = this.getXCoordinate(parseDate(predTask.start));
        const xEndPred = this.getXCoordinate(parseDate(predTask.end));
        const xStartTask = this.getXCoordinate(parseDate(task.start));
        const xEndTask = this.getXCoordinate(parseDate(task.end));

        let x1 = 0, y1 = yPred;
        let x2 = 0, y2 = yTask;
        
        switch (pred.type) {
          case 'FS':
            // Predecessor End -> Successor Start
            x1 = xEndPred;
            x2 = xStartTask;
            break;
          case 'SS':
            // Predecessor Start -> Successor Start
            x1 = xStartPred;
            x2 = xStartTask;
            break;
          case 'FF':
            // Predecessor End -> Successor End
            x1 = xEndPred;
            x2 = xEndTask;
            break;
          case 'SF':
            // Predecessor Start -> Successor End
            x1 = xStartPred;
            x2 = xEndTask;
            break;
        }

        // Draw orthagonal lines (Z-shape paths)
        let pathD = '';
        const offset = 12;

        if (pred.type === 'FS') {
          if (x2 >= x1 + offset) {
            // Standard FS link
            const midX = x1 + (x2 - x1) / 2;
            pathD = `M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`;
          } else {
            // Successor is scheduled before predecessor finishes: draw a backwards loop
            const loopX = x1 + offset;
            const midY = y1 + (y2 - y1) / 2;
            pathD = `M ${x1} ${y1} L ${loopX} ${y1} L ${loopX} ${midY} L ${x2 - offset} ${midY} L ${x2 - offset} ${y2} L ${x2} ${y2}`;
          }
        } else if (pred.type === 'SS') {
          const minX = Math.min(x1, x2) - offset;
          pathD = `M ${x1} ${y1} L ${minX} ${y1} L ${minX} ${y2} L ${x2} ${y2}`;
        } else if (pred.type === 'FF') {
          const maxX = Math.max(x1, x2) + offset;
          pathD = `M ${x1} ${y1} L ${maxX} ${y1} L ${maxX} ${y2} L ${x2} ${y2}`;
        } else if (pred.type === 'SF') {
          if (x2 >= x1 + offset) {
            const midX = x1 + (x2 - x1) / 2;
            pathD = `M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`;
          } else {
            const loopX = x1 - offset;
            const midY = y1 + (y2 - y1) / 2;
            pathD = `M ${x1} ${y1} L ${loopX} ${y1} L ${loopX} ${midY} L ${x2 + offset} ${midY} L ${x2 + offset} ${y2} L ${x2} ${y2}`;
          }
        }

        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', pathD);
        
        let pathClass = 'dependency-path';
        if (this.chkCritical.checked && task.critical && predTask.critical) {
          pathClass += ' critical';
        }
        path.setAttribute('class', pathClass);
        
        this.dependencyLines.appendChild(path);
      });
    });
  }

  // --- Drag-and-drop Handlers ---

  handleDragStart(e, task, mode) {
    e.preventDefault();
    e.stopPropagation();

    this.draggedTask = task;
    this.dragMode = mode;
    this.startX = e.clientX;

    if (mode === 'shift') {
      this.startVal = parseDate(task.start); // store Date
    } else {
      this.startVal = task.duration; // store integer
    }

    // Create a temporary tooltip box
    this.dragTooltip = document.createElement('div');
    this.dragTooltip.style.position = 'absolute';
    this.dragTooltip.style.backgroundColor = '#1e293b';
    this.dragTooltip.style.color = '#ffffff';
    this.dragTooltip.style.padding = '4px 8px';
    this.dragTooltip.style.borderRadius = '4px';
    this.dragTooltip.style.fontSize = '11px';
    this.dragTooltip.style.zIndex = '1000';
    this.dragTooltip.style.pointerEvents = 'none';
    this.dragTooltip.style.boxShadow = '0 2px 4px rgba(0,0,0,0.2)';
    this.dragTooltip.textContent = 'Dragging...';
    document.body.appendChild(this.dragTooltip);

    this.updateTooltipPos(e);
  }

  handleDragMove(e) {
    if (!this.draggedTask) return;

    const deltaX = e.clientX - this.startX;
    
    // Calculate difference in days based on zoom level cellWidth
    let daysDelta = 0;
    if (this.zoomLevel === 'days') {
      daysDelta = Math.round(deltaX / this.cellWidth);
    } else if (this.zoomLevel === 'weeks') {
      daysDelta = Math.round((deltaX / this.cellWidth) * 7);
    } else { // months
      daysDelta = Math.round((deltaX / this.cellWidth) * 30.4);
    }

    if (this.dragMode === 'shift') {
      const newStart = addDays(this.startVal, daysDelta);
      const newEnd = addDays(newStart, this.draggedTask.duration);
      
      this.dragTooltip.textContent = `Start: ${formatDate(newStart)} (shifted ${daysDelta}d)`;
      
      // Update visual representation in real-time (optional, but premium feedback)
      const group = this.svg.querySelector(`g[data-task-id="${this.draggedTask.id}"]`);
      if (group) {
        const xStart = this.getXCoordinate(newStart);
        const rect = group.querySelector('.gantt-bar-rect');
        if (rect) rect.setAttribute('x', xStart);
        const prog = group.querySelector('.gantt-bar-progress');
        if (prog) prog.setAttribute('x', xStart);
        const text = group.querySelector('.gantt-bar-text');
        if (text) {
          const width = this.getXCoordinate(newEnd) - xStart;
          text.setAttribute('x', xStart + width + 8);
        }
      }
    } else if (this.dragMode === 'resize') {
      // Minimum duration is 0 (milestone) or 1 day
      const newDur = Math.max(0, this.startVal + daysDelta);
      this.dragTooltip.textContent = `Duration: ${newDur} days (variance ${newDur - this.startVal}d)`;

      const group = this.svg.querySelector(`g[data-task-id="${this.draggedTask.id}"]`);
      if (group) {
        const xStart = this.getXCoordinate(parseDate(this.draggedTask.start));
        const newEnd = addDays(parseDate(this.draggedTask.start), newDur);
        const xEnd = this.getXCoordinate(newEnd);
        const width = xEnd - xStart;

        const rect = group.querySelector('.gantt-bar-rect');
        if (rect) rect.setAttribute('width', width);
        const prog = group.querySelector('.gantt-bar-progress');
        if (prog) prog.setAttribute('width', width * (this.draggedTask.progress / 100));
        const handle = group.querySelector('.gantt-drag-handle');
        if (handle) handle.setAttribute('x', xEnd - 6);
        const text = group.querySelector('.gantt-bar-text');
        if (text) text.setAttribute('x', xEnd + 8);
      }
    }

    this.updateTooltipPos(e);
  }

  handleDragEnd() {
    if (!this.draggedTask) return;

    if (this.dragTooltip) {
      this.dragTooltip.remove();
      this.dragTooltip = null;
    }

    // Capture the final visual offsets to evaluate the final updates
    const group = this.svg.querySelector(`g[data-task-id="${this.draggedTask.id}"]`);
    if (group) {
      if (this.dragMode === 'shift') {
        const rect = group.querySelector('.gantt-bar-rect') || group.querySelector('.gantt-bar-milestone');
        let newX = 0;
        if (rect.tagName === 'polygon') {
          const points = rect.getAttribute('points').split(' ')[0].split(',');
          newX = parseFloat(points[0]);
        } else {
          newX = parseFloat(rect.getAttribute('x'));
        }
        
        const finalStartDate = this.getDateFromX(newX);
        this.draggedTask.start = formatDate(finalStartDate);
      } else if (this.dragMode === 'resize') {
        const rect = group.querySelector('.gantt-bar-rect');
        const finalWidth = parseFloat(rect.getAttribute('width'));
        const days = Math.round(this.getDateFromX(this.getXCoordinate(parseDate(this.draggedTask.start)) + finalWidth) - parseDate(this.draggedTask.start)) / (1000 * 60 * 60 * 24);
        
        // Calculate standard duration
        const start = parseDate(this.draggedTask.start);
        const finalEnd = this.getDateFromX(this.getXCoordinate(start) + finalWidth);
        this.draggedTask.duration = Math.max(0, diffDays(finalEnd, start));
      }

      this.app.rescheduleAndRefresh();
    }

    this.draggedTask = null;
    this.dragMode = null;
  }

  updateTooltipPos(e) {
    if (!this.dragTooltip) return;
    this.dragTooltip.style.left = `${e.pageX + 15}px`;
    this.dragTooltip.style.top = `${e.pageY + 15}px`;
  }
}

// CommonJS Exports for Node.js Testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { GanttChartController };
}
