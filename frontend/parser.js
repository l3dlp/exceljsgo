/**
 * File Parser Module
 * Handles file validation and delegates reading logic to the background Web Worker.
 */

const MAX_FILE_SIZE = 1024 * 1024 * 1024; // 1GB limit for massive parsing

let workerInstance = null;

function getWorker() {
  if (!workerInstance) {
    workerInstance = new Worker('/static/worker.js');
  }
  return workerInstance;
}

export function parseFile(file) {
  return new Promise((resolve, reject) => {
    if (!file) {
      return reject(new Error("No file provided"));
    }
    if (file.size > MAX_FILE_SIZE) {
      return reject(new Error(`File is too large. Max size is 1GB`));
    }

    const name = file.name.toLowerCase();
    let type = '';
    if (name.endsWith('.csv')) {
      type = 'csv';
    } else if (name.endsWith('.xlsx') || name.endsWith('.xls')) {
      type = 'xlsx';
    } else {
      return reject(new Error("Unsupported file format. Please upload CSV or XLSX."));
    }

    const worker = getWorker();
    
    // Create a temporary exact one-time listener for this file
    const messageHandler = (e) => {
      worker.removeEventListener('message', messageHandler);
      worker.removeEventListener('error', errorHandler);
      
      const res = e.data;
      if (res.success) {
        resolve({ headers: res.headers, data: res.data });
      } else {
        reject(new Error(res.error));
      }
    };

    const errorHandler = (err) => {
      worker.removeEventListener('message', messageHandler);
      worker.removeEventListener('error', errorHandler);
      reject(new Error("Fatal Worker Error: " + err.message));
    };

    worker.addEventListener('message', messageHandler);
    worker.addEventListener('error', errorHandler);

    // Send the blob/File to the worker natively
    worker.postMessage({ file, type });
  });
}
