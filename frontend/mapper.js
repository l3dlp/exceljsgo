/**
 * Mapper logic for pairing file columns to standard system fields.
 */

// Define dynamic schema that gets hydrated from API
export let InternalSchema = [];

export async function loadSchema() {
  try {
    const res = await fetch('/api/schema');
    const data = await res.json();
    InternalSchema = data.map(row => ({
      key: row.target_key,
      label: row.label,
      required: row.is_required,
      regex: row.regex_pattern,
      aliases: [row.target_key, row.label.toLowerCase()]
    }));
  } catch (e) {
    console.error("Failed to load schema:", e);
  }
}

export function buildMappingUI(sourceHeaders, currentMapping, containerId, onMappingChange) {
  const container = document.getElementById(containerId);
  container.innerHTML = '';
  
  InternalSchema.forEach(field => {
    // Auto-map based on aliases if not already mapped
    if (!currentMapping[field.key]) {
      const bestMatch = sourceHeaders.find(h => 
        [field.key, ...field.aliases].includes(h.toLowerCase().trim())
      );
      if (bestMatch) {
        currentMapping[field.key] = bestMatch;
      }
    }

    const row = document.createElement('div');
    row.className = 'mapping-row';
    
    // Header / Label container
    const headerDiv = document.createElement('div');
    headerDiv.className = 'mapping-row-header';
    
    const label = document.createElement('span');
    label.className = 'mapping-target-label';
    label.textContent = field.label;
    headerDiv.appendChild(label);

    if (field.required) {
      const badge = document.createElement('span');
      badge.className = 'mapping-required-badge';
      badge.textContent = 'Required';
      headerDiv.appendChild(badge);
    }
    
    row.appendChild(headerDiv);

    // Select input for mapping
    const select = document.createElement('select');
    select.className = 'mapping-source-select';
    select.dataset.targetField = field.key;
    
    const defaultOption = document.createElement('option');
    defaultOption.value = '';
    defaultOption.textContent = '-- Ignore / Do not map --';
    select.appendChild(defaultOption);

    sourceHeaders.forEach(hdr => {
      const option = document.createElement('option');
      option.value = hdr;
      option.textContent = hdr;
      select.appendChild(option);
    });

    // Set currently selected value
    if (currentMapping[field.key]) {
      select.value = currentMapping[field.key];
    }
    
    select.addEventListener('change', (e) => {
      onMappingChange(field.key, e.target.value);
    });

    row.appendChild(select);
    container.appendChild(row);
  });
}
