import { InternalSchema } from './mapper.js';

/**
 * Validates the loaded data against the current mapping and schema.
 * @param {Array} data The raw dataset
 * @param {Object} mapping The current mapping (targetKey -> sourceColumn)
 * @returns {Object} validationResult with boolean isValid and array of errors.
 */
export function validateData(data, mapping) {
  const rowErrors = [];
  const globalErrors = [];
  
  const requiredFields = InternalSchema.filter(f => f.required);
  
  // 1. Global mapping checks
  requiredFields.forEach(reqField => {
    if (!mapping[reqField.key]) {
      globalErrors.push({
        type: 'global',
        field: reqField.key,
        message: `Required mapped field: "${reqField.label}"`
      });
    }
  });

  // 2. Row data checks (only if field is mapped)
  data.forEach((row, index) => {
    // Required Values
    requiredFields.forEach(reqField => {
      const colName = mapping[reqField.key];
      if (colName) {
        const val = row[colName];
        if (val === undefined || val === null || String(val).trim() === '') {
          rowErrors.push({
            row: index,
            column: colName,
            field: reqField.key,
            message: `Missing required value for "${reqField.label}" in row ${index + 1}`
          });
        }
      }
    });

    // Dynamic Data checks including regex
    InternalSchema.forEach(field => {
      const colName = mapping[field.key];
      if (colName) {
        const val = row[colName];
        
        // Required Values checked already by req loop, but let's check format here
        if (field.regex && val && String(val).trim() !== '') {
          try {
            const regex = new RegExp(field.regex);
            if (!regex.test(String(val))) {
              rowErrors.push({
                row: index,
                column: colName,
                field: field.key,
                message: `Invalid format for "${field.label}" ("${val}") in row ${index + 1}`
              });
            }
          } catch (e) {
             console.error("Invalid regex pattern from backend DB", e);
          }
        }
      }
    });
  });

  return {
    isValid: globalErrors.length === 0 && rowErrors.length === 0,
    globalErrors,
    rowErrors
  };
}

export function renderValidationErrors(validationResult, containerId) {
  const container = document.getElementById(containerId);
  const panel = container.closest('.error-panel');
  container.innerHTML = '';
  
  if (validationResult.isValid) {
    if (panel) panel.classList.add('hidden');
    return;
  }
  
  if (panel) panel.classList.remove('hidden');

  validationResult.globalErrors.forEach(err => {
    const li = document.createElement('li');
    li.innerHTML = `<strong>Map Error:</strong> ${err.message}`;
    container.appendChild(li);
  });
  
  // Cap displayed errors to prevent DOM bloat
  const displayErrors = validationResult.rowErrors.slice(0, 50);
  displayErrors.forEach(err => {
    const li = document.createElement('li');
    li.innerHTML = `<strong>Data Error:</strong> <span>${err.message}</span>`;
    container.appendChild(li);
  });
  
  if (validationResult.rowErrors.length > 50) {
    const li = document.createElement('li');
    li.textContent = `...and ${validationResult.rowErrors.length - 50} more errors.`;
    container.appendChild(li);
  }
}
