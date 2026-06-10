/**
 * Horizon PM Integration Hub Controller
 */

class IntegrationController {
  constructor(app) {
    this.app = app;
    this.feedContainer = document.getElementById('coauthoring-feed-container');
    this.btnSimulate = document.getElementById('btn-trigger-collaborator-change');
    this.btnExportICS = document.getElementById('btn-export-ics');
    this.toastContainer = document.getElementById('toast-container');
    
    this.collaborators = ['Sarah (Design)', 'Mike (Backend)', 'Alex (QA)', 'Operations Bot'];
    this.actions = [
      'logged 4 hours work on task',
      'completed task',
      'uploaded asset wireframe.pdf to task',
      'added comment: "Ready for review"',
      'synchronized calendar updates',
      'triggered Slack build notification'
    ];

    this.initEvents();
    this.startAutoSimulation();
  }

  initEvents() {
    // Manual co-authoring trigger
    this.btnSimulate.addEventListener('click', () => this.simulateCollaboratorAction());
    
    // Calendar export
    this.btnExportICS.addEventListener('click', () => this.exportToICS());
  }

  startAutoSimulation() {
    // Automatically log a remote action every 25 seconds to feel "alive"
    setInterval(() => {
      if (Math.random() < 0.4) {
        this.simulateCollaboratorAction();
      }
    }, 25000);
  }

  simulateCollaboratorAction() {
    const randomName = this.collaborators[Math.floor(Math.random() * this.collaborators.length)];
    const randomAction = this.actions[Math.floor(Math.random() * this.actions.length)];
    
    // Choose a random task if available
    const tasks = this.app.state.tasks;
    let taskPart = '';
    if (tasks.length > 0) {
      const task = tasks[Math.floor(Math.random() * tasks.length)];
      taskPart = ` "${task.name}"`;
    }

    const timeStr = new Date().toLocaleTimeString();
    const message = `${randomName} ${randomAction}${taskPart}.`;

    // Append to co-authoring log pane
    const entry = document.createElement('div');
    entry.className = 'feed-entry collaborator-entry';
    entry.innerHTML = `
      <span class="feed-time">${timeStr}</span>
      <span class="feed-text">${message}</span>
    `;
    this.feedContainer.appendChild(entry);
    
    // Auto-scroll to bottom
    this.feedContainer.scrollTop = this.feedContainer.scrollHeight;

    // Toast alert notification
    this.showToast(message, 'info');
  }

  showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    
    toast.innerHTML = `
      <span class="toast-msg">${message}</span>
      <button class="toast-close">&times;</button>
    `;

    // Bind close
    const closeBtn = toast.querySelector('.toast-close');
    closeBtn.addEventListener('click', () => {
      toast.classList.remove('active');
      setTimeout(() => toast.remove(), 300);
    });

    this.toastContainer.appendChild(toast);
    
    // Force reflow and slide in
    setTimeout(() => {
      toast.classList.add('active');
    }, 10);

    // Auto close after 3.5 seconds
    setTimeout(() => {
      if (toast.parentNode) {
        toast.classList.remove('active');
        setTimeout(() => toast.remove(), 300);
      }
    }, 3500);
  }

  exportToICS() {
    const tasks = this.app.state.tasks;
    if (tasks.length === 0) {
      this.showToast('No tasks to export.', 'warning');
      return;
    }

    // Build standard ICS file format content
    let ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Horizon PM//Project Calendar//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH'
    ];

    tasks.forEach(task => {
      const start = parseDate(task.start);
      const end = parseDate(task.end);

      const startICS = formatDateICS(start);
      const endICS = formatDateICS(end);
      const uid = `task-${task.id}-horizonpm@ucb.edu`;

      ics = ics.concat([
        'BEGIN:VEVENT',
        `UID:${uid}`,
        `DTSTART;VALUE=DATE:${startICS}`,
        `DTEND;VALUE=DATE:${endICS}`,
        `SUMMARY:${task.name}`,
        `DESCRIPTION:Duration: ${task.duration} days. Progress: ${task.progress}%. Predecessors: ${task.predecessors || 'None'}`,
        'STATUS:CONFIRMED',
        'END:VEVENT'
      ]);
    });

    ics.push('END:VCALENDAR');
    const icsContent = ics.join('\r\n');

    // Create browser file download trigger
    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    
    const projectTitle = document.getElementById('project-title-text').textContent.trim().replace(/\s+/g, '_');
    link.download = `${projectTitle || 'project'}_schedule.ics`;
    
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    this.showToast('Downloaded .ics file. Import it to Google Calendar/Outlook!', 'success');
  }
}

// Helpers
function formatDateICS(date) {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}${mm}${dd}`;
}

// CommonJS Exports for Node.js Testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { IntegrationController };
}
