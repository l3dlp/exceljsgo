# TODO, Vision Future & Audit de Sécurité

Ce document rassemble la configuration permettant l'import dynamique, liste nos recommandations d'évolution, ainsi qu'un audit drastique de sécurité.

---

## 1. Rendre les Champs 100% Personnalisables (Dynamic Schema Setup)

Actuellement, le front (`mapper.js`) et le backend (`handler.go`) reposent sur un schéma ciblé (Nom, Email, Téléphone, etc.). Voici le setup détaillé pour rendre la solution "Schema-agnostic" :

**Côté Backend (Go) :**
- [x] **Dictionnaire BDD :** Créer une table `import_schemas` (id, target_key, label, is_required, regex_pattern).
- [x] **API Configuration :** Exposer une route `GET /api/schema` livrant cette configuration sous format JSON.
- [x] **Payload Typé Dynamiquement :** Le `ImportHandler` ne doit plus se mapper sur les structures `FrontendRecord` statiques, mais accepter des interfaces génériques en JSON : `[]map[string]interface{}`.
- [x] **Persistance Souple :** Le `repository.go` va looper sur chaque dictionnaire transmis. Il vérifiera si les clés matchent le Master Schema. Outre les champs immuables à stocker dans la table `cards`, **tout le reste** sera arbitrairement dumpé dans la table `card_meta` via les requêtes paramétrées.

**Côté Frontend (JS) :**
- [x] **Hydratation du Schéma :** `importer.js` fera un `fetch()` vers `/api/schema` pour remplacer la constante durcie `InternalSchema`.
- [x] **Validation Autonome :** `validator.js` se basera dynamiquement sur l'intégrité de ce dictionnaire (ex: "est-ce que `required: true` ?" // "est-ce que ma valeur matche sa custom `regex_pattern` téléchargée ?").

---

## 2. Suggestions d'Améliorations Systémiques

- [x] **Workers de Parsing` (Frontend) :** Les massifs fichiers (1Go) étoufferont le Main Thread UI. Déplacer `SheetJS` et `PapaParse` dans un **Web Worker** pour désynchroniser le parsing de l'affichage. (Résolu et encapsulé via `worker.js`).
- [x] **Rétention des Fichiers Sources :** La route `/api/upload` a été initialement posée pour persister physiquement le fichier source sur le serveur, créant une trace audit "Fichier Original VS Données Insérées". *(Suivant : relier l'UI à cet endpoint en multipart/form-data).*
- [x] **Batch Processing & Message Queue :** Exécuter une insertion synchrone via une boucle bloque l'HTTP et peut faire "Time out" au bout de 60sec par le navigateur. Intégrer un système asynchrone (Redis, RabbitMQ) ou GoRoutines. (Résolu via goroutine HTTP 202).
- [x] **Streaming Chunker :** PapaParse gère les "Streams". Le front doit balancer le JSON par paquets de 1 000 (Bulk Send) et non en envoyant tout d'un trait. (Résolu en VanillaJS CHUNK_SIZE).

---

## 3. AUDIT DE SÉCURITÉ "MALADE MENTAL" ⚠️

Niveau maximum de paranoïa : l'application locale fonctionne, voici le suivi des menaces critiques :

### A. Déni de Service & Paralysie (DoS / ReDoS)
- [x] **Bombardement Payload (OOM) :** Un hackeur pouvait taper `POST /api/import` via cURL avec un JSON de 20 Go pour OOM le serveur. *Mitigation actée :* Middleware Gin `MaxBytesReader` limitant strictement le corps des requêtes HTTP à 10 MB par appel.
- [x] **Expressions Régulières Catastrophiques (ReDoS) :** Si les expressions régulières de validation (Regex) deviennent configurables par un admin, un pattern malformé par une entrée très spécifique pourrait freezer le serveur. *➜ Mitigation actée : Validation bloquante implémentée dans `handler.go` limitant la regex exclusive à `regexp` de Go (moteur Re2 $O(n)$) détruisant formellement toute tentative de Backtracking Exponentiel.*

### B. Mutilation du DOM et de Scripts (XSS)
- [x] **DOM Clobbering / XSS :** DOMPurify a été intelligemment chargé en CDN dans `index.html`. Et mis en protection blindée via un fallback `textContent` dans la boucle de rendu de Parse côté Javascript !

### C. Injection & Path Traversal Mortel
- [x] **Injections Paramétriques SQLi :** Les requêtes `database/sql` de Go exploitent la liaison forte avec des variables mutées (`?`). Totalement immunisés sur la donnée entrante. Gardez cela ainsi, ne jamais concaténer les noms SQL.
- [x] **Upload Path Traversal :** `/api/upload` stocke des CSV physiques sous peu avec stricte barrière `filepath.Ext`, Magic numbers `http.DetectContentType`, et injection UUID neutralisant formellement `../../../etc/passwd`.

### D. Vol de Session Subreptice (CSRF)
- [x] **Cors-site request forgery :** Extrême sécurité appliquée en backend. Le `Gin Session` & `CSRF middleware` est implémenté avec succès, rejetant désormais toute requête malicieuse cross-domain sans jeton. Validé : Le frontend utilise `fetch('/api/csrf')` avec le Header `X-CSRF-TOKEN` !

### E. Fuites sur Standard Out (RGPD / HIPAA Breach)
- [x] **Empoisonnement de Log stdout :** Dans le `ProcessImportRecords` de la branche Error, l'e-mail du client est imprimé pour le débogage. Lors d'un log massif, le RGPD est violé si ce serveur expédie ses données vers Datadog/Cloudwatch. *➜ Mitigation actée : Implémentation de fonctions de hachage et de dés-identification (`maskEmail`, `maskName`) nettoyant nativement toute PII avant impression stdout.*
