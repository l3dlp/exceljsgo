CREATE DATABASE IF NOT EXISTS excelgojs;
USE excelgojs;

CREATE TABLE IF NOT EXISTS cards (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS card_meta (
    id INT AUTO_INCREMENT PRIMARY KEY,
    id_card INT NOT NULL,
    `key` VARCHAR(100) NOT NULL,
    `value` TEXT,
    FOREIGN KEY (id_card) REFERENCES cards(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS card_tags (
    id INT AUTO_INCREMENT PRIMARY KEY,
    id_card INT NOT NULL,
    tag VARCHAR(100) NOT NULL,
    FOREIGN KEY (id_card) REFERENCES cards(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS import_schemas (
    id INT AUTO_INCREMENT PRIMARY KEY,
    target_key VARCHAR(100) NOT NULL UNIQUE,
    label VARCHAR(255) NOT NULL,
    is_required BOOLEAN NOT NULL DEFAULT FALSE,
    regex_pattern VARCHAR(255) NULL
);

INSERT IGNORE INTO import_schemas (target_key, label, is_required, regex_pattern) VALUES 
('title', 'Name', 1, '^[A-Za-z\\\\s]+$'),
('email', 'Email', 1, '^[a-zA-Z0-9._%+\\\\-]+@[a-zA-Z0-9.\\\\-]+\\\\.[a-zA-Z]{2,}$'),
('phone', 'Phone', 0, '^\\\\+?[0-9]{10,15}$'),
('company', 'Company', 0, NULL);
