/**
 * Horizon PM Custom Fields & Formulas View Controller
 */
class CustomFieldsController {
  constructor(app) {
    this.app = app;
    this.listBody = document.getElementById('custom-fields-list-body');
    
    // Add Custom Field form elements
    this.modal = document.getElementById('modal-custom-field');
    this.form = document.getElementById('form-custom-field');
    this.fieldTypeSelect = document.getElementById('field-type');
    this.formulaWrapper = document.getElementById('field-formula-wrapper');
    this.chkUseIndicators = document.getElementById('chk-use-indicators');
    this.indicatorsPanel = document.getElementById('indicators-settings-panel');
    
    this.initEvents();
  }

  initEvents() {
    // Dropdown change for type: show/hide formula field
    this.fieldTypeSelect.addEventListener('change', (e) => {
      if (e.target.value === 'formula') {
        this.formulaWrapper.style.display = 'block';
      } else {
        this.formulaWrapper.style.display = 'none';
      }
    });

    // Checkbox change for indicators: show/hide thresholds
    this.chkUseIndicators.addEventListener('change', (e) => {
      if (e.target.checked) {
        this.indicatorsPanel.style.display = 'block';
      } else {
        this.indicatorsPanel.style.display = 'none';
      }
    });

    // Trigger modal open
    document.getElementById('btn-add-custom-field').addEventListener('click', () => this.showModal());
    document.getElementById('btn-close-custom-modal').addEventListener('click', () => this.hideModal());
    document.getElementById('btn-cancel-custom-modal').addEventListener('click', () => this.hideModal());

    // Submit form
    this.form.addEventListener('submit', (e) => this.handleSubmit(e));
  }

  showModal() {
    this.form.reset();
    this.formulaWrapper.style.display = 'none';
    this.indicatorsPanel.style.display = 'none';
    this.modal.classList.add('active');
  }

  hideModal() {
    this.modal.classList.remove('active');
  }

  handleSubmit(e) {
    e.preventDefault();
    
    const title = document.getElementById('field-title').value.trim();
    const type = this.fieldTypeSelect.value;
    const formula = document.getElementById('field-formula').value.trim();
    const useIndicators = this.chkUseIndicators.checked;
    
    // Validate title: should not clash with standard columns or exist already
    const forbidden = ['WBS', 'Task Name', 'Start', 'Finish', 'Duration', 'Predecessors', 'Assignees', '% Comp', 'Actions'];
    if (forbidden.includes(title)) {
      alert(`Title "${title}" is a reserved system column name.`);
      return;
    }

    const currentFields = this.app.state.customFields || [];
    if (currentFields.some(cf => cf.title.toLowerCase() === title.toLowerCase())) {
      alert(`Column "${title}" already exists.`);
      return;
    }

    // Prepare indicator rules
    const rules = {
      enabled: useIndicators,
      red: parseFloat(document.getElementById('indicator-red').value) || 0,
      yellow: parseFloat(document.getElementById('indicator-yellow').value) || 0
    };

    const newField = {
      title,
      type,
      formula: type === 'formula' ? formula : '',
      useIndicators,
      indicatorRules: rules
    };

    if (!this.app.state.customFields) {
      this.app.state.customFields = [];
    }

    this.app.state.customFields.push(newField);
    
    // Initialize empty custom fields on existing tasks
    this.app.state.tasks.forEach(task => {
      if (!task.customFields) task.customFields = {};
      if (task.customFields[title] === undefined) {
        task.customFields[title] = type === 'formula' ? '' : '';
      }
    });

    this.app.saveAndRefresh();
    this.hideModal();
    this.app.showNotification(`Created custom column "${title}".`, 'success');
  }

  handleDeleteField(title) {
    if (confirm(`Are you sure you want to delete custom column "${title}"? This deletes all data for this field across all tasks.`)) {
      this.app.state.customFields = this.app.state.customFields.filter(cf => cf.title !== title);
      
      // Clean up task records
      this.app.state.tasks.forEach(t => {
        if (t.customFields) {
          delete t.customFields[title];
        }
      });

      this.app.saveAndRefresh();
      this.app.showNotification(`Deleted column "${title}".`, 'warning');
    }
  }

  render() {
    this.listBody.innerHTML = '';
    const fields = this.app.state.customFields || [];

    if (fields.length === 0) {
      this.listBody.innerHTML = '<tr><td colspan="6" style="text-align: center; color: var(--text-muted);">No custom columns configured. Click "Create Custom Field" to add one!</td></tr>';
      return;
    }

    fields.forEach(field => {
      const tr = document.createElement('tr');
      
      let rulesText = 'Disabled';
      if (field.useIndicators && field.indicatorRules) {
        rulesText = `Red: &gt;=${field.indicatorRules.red}, Yellow: &gt;=${field.indicatorRules.yellow}`;
      }

      tr.innerHTML = `
        <td class="font-semibold" style="color: var(--text-primary);">${field.title}</td>
        <td><span class="project-meta-badge">${field.type}</span></td>
        <td>${field.type === 'formula' ? 'Yes' : 'No'}</td>
        <td><code>${field.formula || '-'}</code></td>
        <td>${rulesText}</td>
        <td>
          <button class="btn btn-secondary btn-sm" id="btn-del-cf-${field.title.replace(/\s+/g, '-')}">Delete</button>
        </td>
      `;

      // Bind delete action
      const btn = tr.querySelector(`#btn-del-cf-${field.title.replace(/\s+/g, '-')}`);
      btn.addEventListener('click', () => this.handleDeleteField(field.title));

      this.listBody.appendChild(tr);
    });
  }
}

// CommonJS Exports for Node.js Testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { CustomFieldsController };
}
