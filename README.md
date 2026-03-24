# VanillaJS Excel Import Tool

A powerful, JS-frameworkless, client-heavy CSV and XLSX data importing tool backed by a Golang Gin-gonic REST API and MySQL. 
This application provides a highly resilient, enterprise-grade data ingestion pipeline capable of parsing gigabyte-scale spreadsheets seamlessly while executing advanced server-side validation.

## 🌟 Key Features (Production Ready)

### 🚀 High-Performance Frontend (Vanilla JS)
- **Web Workers Offloading:** `SheetJS` and `PapaParse` run entirely in background threads (`worker.js`). You can ingest **1GB+ files** without ever freezing the main UI (60fps guaranteed).
- **Chunk Streaming:** Mapped JSON payloads are dispatched to the backend asynchronously in throttled batches (e.g., 1000 rows/request) to prevent browser network timeouts.
- **Dynamic Schema Hydration:** The frontend autonomously fetches configurations from the `/api/schema` route governing UI logic, validation (`validator.js`), and mapping choices (`mapper.js`).

### 🛡️ Military-Grade Security Backend (Golang)
- **ReDoS Immunity:** Structured validations leverage Google's RE2 `regexp` natively within Go ($O(n)$ linear time execution), mathematically prohibiting Catastrophic Backtracking and Regex Denial of Service.
- **OOM & DoS Protection:** Implements `MaxBytesReader` middleware strictly dropping maliciously massive payload queries (capped at 10MB per batch).
- **Session & CSRF Shields:** Gin `sessions` combined with CSRF tokens enforce boundary integrity, completely blocking cross-site forgery.
- **Path Traversal Defenses:** Uploaded files leverage UUID persistence guarded strictly via MIME Magic Bytes (`http.DetectContentType`) instead of relying purely on falsifiable `.csv` extensions.
- **DOM Clobbering / XSS Prevention:** Ingested cells are strictly sanitized on the client via `DOMPurify` with native string fallbacks.
- **GDPR / HIPAA Log Anonymization:** Engineering error traces (`stdout`) masking algorithms natively obfuscate all Personally Identifiable Information (PII) before telemetry ingestion (e.g., `j***e@doe.com`).

---

## 🗂 Project Architecture

The architecture relies on strict physical separation to easily drop the frontend statics onto CDNs while routing the backend executable dynamically:

- `/frontend/` - Contains the HTML/CSS and Vanilla JS logic orchestrating background parsing (`SheetJS`, `PapaParse` via Web Workers), interactive mappings, and DOM validations.
- `/backend/` - The Golang service orchestrating bulk payload insertion. Encapsulates HTTP Handlers, standard Services, and pure SQL `database/sql` Repositories.
- `/bin/` - Contains the build script and targeting binary deployment.
- `/uploads/` - Represents local storage dynamically read by the Go server root directory to allow historical viewing of locally managed raw files.

## 🚀 How to Run

### 1. Database Setup
First, ensure you have a running MySQL instance. Apply the database definitions:
```bash
mysql -u root -p < schema.sql
```

### 2. Compilation
Use the included build script which natively packages the `/backend` logic into `/bin/server`.
```bash
chmod +x ./bin/build.sh
./bin/build.sh
```

### 3. Execution
Set the Database connection via the `MYSQL_DSN` mapping string, and execute from the root directory so relative static paths (`./frontend`, `./uploads`) load correctly:
```bash
export MYSQL_DSN="root:@tcp(127.0.0.1:3306)/excelgojs?parseTime=true"
./bin/server
```

### 4. Play
The server spins up on **Port 8101**.
Navigate to [http://localhost:8101/](http://localhost:8101/) to view your existing uploads pool, or head dynamically to **+ Add New Upload** to map brand new spreadsheets interactively.

## 👨‍💻 Agents & Logs Tracker
Please reference `TODO.md` and the internal `agents/*.xml` directory spanning details mapping the specific structural transitions that transformed this project into a secure, production-grade application.
