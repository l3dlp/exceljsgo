import { parseFile } from './parser.js';
import { buildMappingUI, loadSchema } from './mapper.js';
import { validateData, renderValidationErrors } from './validator.js';

// --- State Management ---
export const state = {
  raw_data: [],
  headers: [],
  mapping: {}, 
  validated_data: [],
  file: null,
  fileId: null
};

// --- DOM Elements ---
const dropzone = document.getElementById('dropzone');
const dropzoneLabel = document.getElementById('dropzone-label');
const fileInput = document.getElementById('file-input');
const loadingIndicator = document.getElementById('loading-indicator');
const workspace = document.getElementById('workspace');
const resetButton = document.getElementById('reset-button');
const submitButton = document.getElementById('submit-button');

// --- Initialization ---
let csrfToken = '';

async function init() {
  await loadSchema();
  await fetchCsrfToken();
  setupDragAndDrop();
  setupEventListeners();
}

async function fetchCsrfToken() {
  try {
    const res = await fetch('/api/csrf');
    const data = await res.json();
    csrfToken = data.csrf_token;
  } catch(e) {
    console.warn("Could not fetch CSRF token");
  }
}

function setupDragAndDrop() {
  ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
    dropzoneLabel.addEventListener(eventName, preventDefaults, false);
  });

  ['dragenter', 'dragover'].forEach(eventName => {
    dropzoneLabel.addEventListener(eventName, () => {
      dropzoneLabel.classList.add('dragover');
    }, false);
  });

  ['dragleave', 'drop'].forEach(eventName => {
    dropzoneLabel.addEventListener(eventName, () => {
      dropzoneLabel.classList.remove('dragover');
    }, false);
  });

  dropzoneLabel.addEventListener('drop', handleDrop, false);
}

function setupEventListeners() {
  fileInput.addEventListener('change', handleFileSelect, false);
  
  resetButton.addEventListener('click', () => {
    // Reset state and UI
    state.raw_data = [];
    state.headers = [];
    state.mapping = {};
    state.validated_data = [];
    state.file = null;
    state.fileId = null;
    fileInput.value = ''; // Clear input

    workspace.classList.add('hidden');
    dropzone.classList.remove('hidden');
    
    // Clear dynamic UI areas (placeholder for later)
    document.getElementById('preview-thead').innerHTML = '';
    document.getElementById('preview-tbody').innerHTML = '';
    document.getElementById('mapping-container').innerHTML = '';
    document.getElementById('validation-messages').innerHTML = '';
    document.getElementById('validation-panel').classList.add('hidden');
    submitButton.disabled = true;
    submitButton.textContent = 'Import Data';
  });

  submitButton.addEventListener('click', finalizeImport, false);
}

function preventDefaults(e) {
  e.preventDefault();
  e.stopPropagation();
}

function handleDrop(e) {
  const dt = e.dataTransfer;
  const files = dt.files;
  if (files && files.length > 0) {
    processFile(files[0]);
  }
}

function handleFileSelect(e) {
  const files = e.target.files;
  if (files && files.length > 0) {
    processFile(files[0]);
  }
}

async function uploadRawFile(file) {
  const formData = new FormData();
  formData.append('file', file);
  
  const response = await fetch('/api/upload', {
    method: 'POST',
    headers: { 'X-CSRF-Token': csrfToken },
    body: formData
  });

  if (!response.ok) {
    throw new Error('Failed to upload source file for retention');
  }

  const result = await response.json();
  return result.file_id;
}

async function processFile(file) {
  // Hide dropzone, show loader
  dropzone.classList.add('hidden');
  loadingIndicator.classList.remove('hidden');
  
  try {
    const fileId = await uploadRawFile(file);
    const result = await parseFile(file);
    
    state.file = file;
    state.fileId = fileId;
    state.headers = result.headers;
    state.raw_data = result.data;
    
    // Hide loader, show workspace
    loadingIndicator.classList.add('hidden');
    workspace.classList.remove('hidden');
    
    // Proceed to next phases (mapping + UI)
    onDataLoaded();
  } catch (error) {
    loadingIndicator.classList.add('hidden');
    dropzone.classList.remove('hidden');
    alert(`Error: ${error.message}`);
    // Clear input
    fileInput.value = '';
  }
}

function onDataLoaded() {
  console.log("Data loaded successfully!", state.headers, `Total Rows: ${state.raw_data.length}`);
  
  // Create mapping UI
  buildMappingUI(state.headers, state.mapping, 'mapping-container', handleMappingChange);
  
  // Render table
  renderPreview();
  
  // Run initial validation
  runValidationCycle(); 
}

function handleMappingChange(targetField, sourceHeader) {
  // Update state mapping
  if (sourceHeader === "") {
    delete state.mapping[targetField];
  } else {
    state.mapping[targetField] = sourceHeader;
  }
  
  // Run validation again
  runValidationCycle();
}

function runValidationCycle() {
  const result = validateData(state.raw_data, state.mapping);
  renderValidationErrors(result, 'validation-messages');
  renderPreview(result);
  
  submitButton.disabled = !result.isValid;
}

function renderPreview(validationResult = null) {
  const thead = document.getElementById('preview-thead');
  const tbody = document.getElementById('preview-tbody');
  const countSpan = document.getElementById('preview-count');
  
  thead.innerHTML = '';
  tbody.innerHTML = '';
  
  const headers = state.headers;
  const rows = state.raw_data.slice(0, 20); // Lazy render just 20 manually
  countSpan.textContent = Math.min(state.raw_data.length, 20);
  
  const trHead = document.createElement('tr');
  headers.forEach(h => {
    const th = document.createElement('th');
    th.textContent = h;
    trHead.appendChild(th);
  });
  thead.appendChild(trHead);
  
  rows.forEach((rowData, rowIndex) => {
    const tr = document.createElement('tr');
    headers.forEach(h => {
      const td = document.createElement('td');
      const rawHtml = rowData[h] !== undefined ? rowData[h] : '';
      if (window.DOMPurify) {
        td.innerHTML = window.DOMPurify.sanitize(String(rawHtml));
      } else {
        td.textContent = rawHtml; // Fallback sécurisé en cas de défaut du CDN
      }
      
      // Inline Error Highlighting
      if (validationResult && !validationResult.isValid) {
        const hasError = validationResult.rowErrors.some(err => err.row === rowIndex && err.column === h);
        if (hasError) {
          td.classList.add('cell-error');
        }
      }
      
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });
}

async function finalizeImport() {
  submitButton.disabled = true;
  submitButton.textContent = "Processing...";
  
  try {
    // Transform raw_data to structured payload based on mappings
    const mappedPayload = state.raw_data.map(row => {
      const record = {};
      Object.keys(state.mapping).forEach(internalKey => {
        record[internalKey] = row[state.mapping[internalKey]];
      });
      return record;
    });
    
    // Chunk streaming
    const CHUNK_SIZE = 1000;
    let totalImported = 0;
    
    for (let i = 0; i < mappedPayload.length; i += CHUNK_SIZE) {
      const chunk = mappedPayload.slice(i, i + CHUNK_SIZE);
      const apiPayload = { records: chunk, file_id: state.fileId };
      
      const response = await fetch('/api/import', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrfToken
        },
        body: JSON.stringify(apiPayload)
      });

      if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          throw new Error(errData.error || `Server responded with ${response.status} on chunk ${i}`);
      }
      totalImported += chunk.length;
    }
    
    alert(`Success: Async import started for ${totalImported} rows.`);
    resetButton.click(); // Reset UI
  } catch (err) {
    alert("Export failed: " + err.message);
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Import Data";
  }
}


// Boot application
init();
