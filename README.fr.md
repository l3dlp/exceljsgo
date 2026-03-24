# Outil d'Importation Excel en VanillaJS

Un outil puissant, sans framework JS bloquant, conçu spécifiquement pour l'importation de massifs fichiers CSV et XLSX propulsé par une API Golang (Gin) + MySQL.
L'application fournit un pipeline d'ingestion robuste aux normes "Entreprise", capable de parser des tableurs titanesques (1Go+) sans le moindre freeze de l'interface, tout en sécurisant drastiquement le Backend.

## 🌟 Fonctionnalités Clés (Prêt pour la Production)

### 🚀 Frontend Haute-Performance (Vanilla JS)
- **Traitement Asynchrone (Web Workers) :** `SheetJS` et `PapaParse` s'exécutent intégralement hors du "Main Thread" (`worker.js`), conservant une interface ultra fluide (60fps) peu importe le poids du document.
- **Streaming par Lots (Chunking) :** L'envoi du JSON final est découpé par lots asynchrones empêchant de saturer la RAM et d'asphyxier la bande passante HTTP.
- **Schéma 100% Dynamique :** L'application construit son interface, ses règles obligatoires et ses vérifications dynamiques depuis la route distante `/api/schema`.

### 🛡️ Sécurité Militaire (Golang Backend)
- **Immunité ReDoS :** La validation structurelle s'opère côté serveur via l'infrastructure regex RE2 de Google ($O(n)$ garantissant un temps d'exécution strictement linéaire), détruisant mathématiquement toute tentative de Déni de Service via Backtracking.
- **Bouclier Anti-OOM (DoS) :** Le Backend plafonne rigoureusement la lecture buffer (`MaxBytesReader`) à 10 Mo par requête pour contrer les bombardements de Payloads aveugles de curieux.
- **Jetons CSRF & Sessions :** Validation middleware rejetant intégralement les falsifications de requêtes intersites automatisées (Cross-Site Request Forgery).
- **Protection Path Traversal :** Les fichiers sources uploadés sont renommés par UUID et audités via les nombres magiques MIME (`http.DetectContentType`) pour expulser les scripts malicieux déguisés.
- **Anti XSS et DOM Clobbering :** Purge proactive des données affichées côté client incluant le bouclier `DOMPurify` combiné à des fallbacks `textContent` intraitables garantissant la neutralisation des injections.
- **Anonymisation RGPD des Logs :** Les erreurs critiques remontées aux ingénieurs ou à Datadog masqueront systématiquement toute donnée personnelle identifiable (PII) sortant de `stdout` (ex: `j***n@doe.com`).

---

## 🗂 Architecture du Projet

L'architecture repose sur une séparation physique stricte :

- `/frontend/` - Contient la logique HTML/CSS et JS Vanilla orchestrant le parsing délocalisé (`SheetJS`, `PapaParse`), l'outil interactif de mapping, et les validations.
- `/backend/` - Le service HTTP en Golang orchestrant l'insertion. Encapsule la distribution des routes REST, la vérification Regex O(n), et les transactions DB pures via `database/sql`.
- `/bin/` - Contient le script de build ainsi que les exécutables ciblant le déploiement.
- `/uploads/` - Dossier de rétention local rendu indexable à travers la route API `/` permettant de naviguer visuellement sur les précédentes données chargées.

## 🚀 Comment l'utiliser

### 1. Setup Base de données
Assurez-vous de posséder une instance MySQL fonctionnelle. Poussez les définitions de la base :
```bash
mysql -u root -p < schema.sql
```

### 2. Compilation
Utilisez le script build embarqué pour empaqueter nativement toute l'API `/backend` dans le binaire unifié `/bin/server`.
```bash
chmod +x ./bin/build.sh
./bin/build.sh
```

### 3. Exécution
Définissez la chaîne de connexion DB dans la variable `MYSQL_DSN`, et exécutez le programme depuis la racine du projet :
```bash
export MYSQL_DSN="root:@tcp(127.0.0.1:3306)/excelgojs?parseTime=true"
./bin/server
```

### 4. Utilisation
Le serveur s'initialise sur le **Port 8101**.
Allez sur [http://localhost:8101/](http://localhost:8101/) pour lister les imports passés, ou cliquez directement sur le bouton **+ Add New Upload** pour utiliser notre injecteur asynchrone hautement paré.

## 👨‍💻 Suivi de Conception
Veuillez vous référer au fichier `TODO.md` ou à la myriade de scripts présents dans `agents/*.xml` pour découvrir la cartographie et l'historique fascinant des pistes d'architectures drastiques qui ont muté ce projet vers une production sécurisée d'une telle ampleur.
