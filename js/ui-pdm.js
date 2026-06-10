/**
 * Horizon PM PDM (Precedence Diagramming Method) Network View Controller
 */

class PDMController {
  constructor(app) {
    this.app = app;
    this.svg = document.getElementById('pdm-svg');
    this.linksGroup = document.getElementById('pdm-links');
    this.nodesGroup = document.getElementById('pdm-nodes');
    
    this.nodeWidth = 200;
    this.nodeHeight = 90;
    this.colSpacing = 280; // nodeWidth + horizontal space
    this.rowSpacing = 140; // nodeHeight + vertical space
  }

  render() {
    this.linksGroup.innerHTML = '';
    this.nodesGroup.innerHTML = '';

    const tasks = this.app.state.tasks;
    if (tasks.length === 0) {
      this.svg.setAttribute('height', '200');
      this.nodesGroup.innerHTML = '<text x="100" y="100" fill="var(--text-muted)" font-size="13">No tasks defined. Please create tasks in the Gantt tab first.</text>';
      return;
    }

    // 1. Run Topological Sort to detect cycles
    const { orderedTasks, hasCycle } = topologicalSort(tasks);
    if (hasCycle) {
      this.svg.setAttribute('height', '200');
      this.nodesGroup.innerHTML = '<text x="50" y="100" fill="var(--danger)" font-weight="bold" font-size="14">⚠️ Circular dependency detected! Fix the schedule cycle to view the PDM Network.</text>';
      return;
    }

    // 2. Compute Level for each task based on dependency depth
    const levelMap = new Map();
    orderedTasks.forEach(task => {
      levelMap.set(task.id, 0);
      const preds = parsePredecessors(task.predecessors);
      preds.forEach(p => {
        if (levelMap.has(p.id)) {
          const predLevel = levelMap.get(p.id);
          levelMap.set(task.id, Math.max(levelMap.get(task.id), predLevel + 1));
        }
      });
    });

    // Save level properties
    tasks.forEach(t => {
      t.level = levelMap.get(t.id) || 0;
    });

    // 3. Group tasks into columns by level
    const columns = [];
    tasks.forEach(t => {
      const lvl = t.level;
      if (!columns[lvl]) columns[lvl] = [];
      columns[lvl].push(t);
    });

    const maxLevel = columns.length - 1;
    const maxRows = Math.max(...columns.map(c => c ? c.length : 0));

    // 4. Update SVG Dimensions
    const totalWidth = (maxLevel + 1) * this.colSpacing + 100;
    const totalHeight = maxRows * this.rowSpacing + 100;
    this.svg.setAttribute('width', Math.max(900, totalWidth));
    this.svg.setAttribute('height', Math.max(500, totalHeight));

    // 5. Establish node positions map
    const posMap = new Map(); // taskId -> {x, y}
    
    // Position nodes and render boxes
    columns.forEach((colTasks, colIdx) => {
      if (!colTasks) return;
      const numTasksInCol = colTasks.length;
      
      colTasks.forEach((task, rowIdx) => {
        // Center vertically
        const colOffset = (maxRows - numTasksInCol) * this.rowSpacing / 2;
        const x = colIdx * this.colSpacing + 50;
        const y = rowIdx * this.rowSpacing + 50 + colOffset;
        
        posMap.set(task.id, { x, y });
      });
    });

    // 6. Draw Markers (Arrowheads)
    this.renderMarkers();

    // 7. Draw Connectors/Arrows (Predecessor -> Successor)
    this.drawConnections(tasks, posMap);

    // 8. Draw Activity Node Boxes
    this.drawNodes(tasks, posMap);
  }

  renderMarkers() {
    let defs = this.svg.querySelector('defs');
    if (!defs) {
      defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
      this.svg.appendChild(defs);
    }
    defs.innerHTML = `
      <marker id="pdm-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#64748b" />
      </marker>
      <marker id="pdm-arrow-critical" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#ef4444" />
      </marker>
    `;
  }

  drawConnections(tasks, posMap) {
    const taskMap = new Map(tasks.map(t => [t.id, t]));

    tasks.forEach(task => {
      const preds = parsePredecessors(task.predecessors);
      const destPos = posMap.get(task.id);
      if (!destPos) return;

      preds.forEach(pred => {
        const predTask = taskMap.get(pred.id);
        const sourcePos = posMap.get(pred.id);
        if (!predTask || !sourcePos) return;

        // Source: Center-Right edge of predecessor box
        const x1 = sourcePos.x + this.nodeWidth;
        const y1 = sourcePos.y + this.nodeHeight / 2;

        // Target: Center-Left edge of successor box
        const x2 = destPos.x;
        const y2 = destPos.y + this.nodeHeight / 2;

        const isCriticalLink = predTask.critical && task.critical;

        // Draw curved Bezier path
        let pathD = '';
        if (x2 > x1 + 20) {
          const ctrlX1 = x1 + (x2 - x1) * 0.4;
          const ctrlX2 = x2 - (x2 - x1) * 0.4;
          pathD = `M ${x1} ${y1} C ${ctrlX1} ${y1}, ${ctrlX2} ${y2}, ${x2} ${y2}`;
        } else {
          // Retrograde curve loop
          const offset = 40;
          pathD = `M ${x1} ${y1} C ${x1 + offset} ${y1}, ${x1 + offset} ${y1 + offset}, ${x1} ${y1 + offset} L ${x2 - offset} ${y2 - offset} C ${x2 - offset} ${y2}, ${x2 - offset} ${y2}, ${x2} ${y2}`;
        }

        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', pathD);
        path.setAttribute('class', `pdm-link-path ${isCriticalLink ? 'critical' : ''}`);
        this.linksGroup.appendChild(path);

        // Draw relationship tag (e.g. FS, SS) in the middle of curve
        const tX = x1 + (x2 - x1) / 2;
        const tY = y1 + (y2 - y1) / 2;

        const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        bg.setAttribute('x', tX - 10);
        bg.setAttribute('y', tY - 7);
        bg.setAttribute('width', '20');
        bg.setAttribute('height', '14');
        bg.setAttribute('class', 'pdm-link-text-bg');
        this.linksGroup.appendChild(bg);

        const txt = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        txt.setAttribute('x', tX);
        txt.setAttribute('y', tY);
        txt.setAttribute('class', 'pdm-link-text');
        txt.textContent = pred.type;
        this.linksGroup.appendChild(txt);
      });
    });
  }

  drawNodes(tasks, posMap) {
    // Formatting function: Shorten date '2026-06-01' -> '06/01'
    const shortDate = (dStr) => {
      if (!dStr) return '-';
      const parts = dStr.split('-');
      if (parts.length < 3) return dStr;
      return `${parts[1]}/${parts[2]}`;
    };

    tasks.forEach((task, idx) => {
      const pos = posMap.get(task.id);
      if (!pos) return;

      const x = pos.x;
      const y = pos.y;

      const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      group.setAttribute('class', 'pdm-node-group');
      group.setAttribute('data-task-id', task.id);

      // Double-click opens edit modal
      group.addEventListener('dblclick', () => this.app.showTaskEditModal(task.id));

      // 1. Box container
      const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rect.setAttribute('x', x);
      rect.setAttribute('y', y);
      rect.setAttribute('width', this.nodeWidth);
      rect.setAttribute('height', this.nodeHeight);
      rect.setAttribute('class', `pdm-node-rect ${task.critical ? 'critical' : ''}`);
      group.appendChild(rect);

      // 2. Header bar
      const header = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      header.setAttribute('x', x + 1);
      header.setAttribute('y', y + 1);
      header.setAttribute('width', this.nodeWidth - 2);
      header.setAttribute('height', '24');
      header.setAttribute('class', `pdm-node-header ${task.critical ? 'critical' : ''}`);
      group.appendChild(header);

      // 3. Header title
      const title = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      title.setAttribute('x', x + 8);
      title.setAttribute('y', y + 13);
      title.setAttribute('class', `pdm-node-text-title ${task.critical ? 'critical' : ''}`);
      
      // Truncate name to fit header (max 22 characters)
      let displayName = task.name;
      if (displayName.length > 22) displayName = displayName.substring(0, 19) + '...';
      title.textContent = `[ID ${idx + 1}] ${displayName}`;
      group.appendChild(title);

      // 4. Grid partition dividers
      // Horizontal dividers
      for (let i = 1; i <= 3; i++) {
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', x);
        line.setAttribute('y1', y + 24 + (i - 1) * 22);
        line.setAttribute('x2', x + this.nodeWidth);
        line.setAttribute('y2', y + 24 + (i - 1) * 22);
        line.setAttribute('class', 'pdm-node-divider');
        group.appendChild(line);
      }
      // Vertical central divider
      const vert = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      vert.setAttribute('x1', x + 100);
      vert.setAttribute('y1', y + 24);
      vert.setAttribute('x2', x + 100);
      vert.setAttribute('y2', y + this.nodeHeight);
      vert.setAttribute('class', 'pdm-node-divider');
      group.appendChild(vert);

      // 5. Grid details text (ES, EF, LS, LF, Dur, Float)
      const details = [
        // Row 1
        { label: 'ES:', value: shortDate(task.start), isLeft: true, row: 0, isCritVal: false },
        { label: 'EF:', value: shortDate(task.end), isLeft: false, row: 0, isCritVal: false },
        // Row 2
        { label: 'LS:', value: shortDate(task.ls), isLeft: true, row: 1, isCritVal: task.critical },
        { label: 'LF:', value: shortDate(task.lf), isLeft: false, row: 1, isCritVal: task.critical },
        // Row 3
        { label: 'Dur:', value: `${task.duration}d`, isLeft: true, row: 2, isCritVal: false },
        { label: 'Float:', value: `${task.float}d`, isLeft: false, row: 2, isCritVal: task.critical }
      ];

      details.forEach(item => {
        const cellX = item.isLeft ? x + 6 : x + 106;
        const valX = item.isLeft ? x + 40 : x + 140;
        const cellY = y + 35 + item.row * 22;

        // Label
        const labelText = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        labelText.setAttribute('x', cellX);
        labelText.setAttribute('y', cellY);
        labelText.setAttribute('class', 'pdm-node-text-label');
        labelText.textContent = item.label;
        group.appendChild(labelText);

        // Value
        const valText = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        valText.setAttribute('x', valX);
        valText.setAttribute('y', cellY);
        valText.setAttribute('class', `pdm-node-text-value ${item.isCritVal ? 'critical' : ''}`);
        valText.textContent = item.value;
        group.appendChild(valText);
      });

      this.nodesGroup.appendChild(group);
    });
  }
}

// CommonJS Exports for Node.js Testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { PDMController };
}
