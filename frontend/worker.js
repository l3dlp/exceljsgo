importScripts(
  "https://cdnjs.cloudflare.com/ajax/libs/PapaParse/5.4.1/papaparse.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"
);

self.onmessage = async function(e) {
  const { file, type } = e.data;

  try {
    let result = { headers: [], data: [] };

    if (type === 'csv') {
      result = await parseCSV(file);
    } else if (type === 'xlsx') {
      result = await parseXLSX(file);
    } else {
      throw new Error(`Unsupported type routed to worker: ${type}`);
    }

    self.postMessage({ success: true, ...result });
  } catch (err) {
    self.postMessage({ success: false, error: err.message });
  }
};

function parseCSV(file) {
  return new Promise((resolve, reject) => {
    self.Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: function(results) {
        resolve({
          headers: results.meta.fields || [],
          data: results.data
        });
      },
      error: function(err) {
        reject(new Error(err.message));
      }
    });
  });
}

function parseXLSX(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = function(e) {
      try {
        const data = new Uint8Array(e.target.result);
        const workbook = self.XLSX.read(data, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        
        // Output raw grid
        const jsonData = self.XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: "" });
        
        if (jsonData.length === 0) {
          return resolve({ headers: [], data: [] });
        }
        
        const headers = jsonData[0].map(h => String(h).trim());
        const rows = [];
        
        for (let i = 1; i < jsonData.length; i++) {
          const rowArr = jsonData[i];
          // Prune physically empty rows
          if (rowArr.every(cell => String(cell).trim() === "")) continue;
          
          const rowObj = {};
          headers.forEach((h, index) => {
            rowObj[h] = rowArr[index];
          });
          rows.push(rowObj);
        }
        
        resolve({ headers: headers, data: rows });
      } catch (err) {
        reject(new Error("Failed to process XLSX ArrayBuffer internally"));
      }
    };
    reader.onerror = () => reject(new Error("Worker failed to read XLSX file stream"));
    reader.readAsArrayBuffer(file);
  });
}
