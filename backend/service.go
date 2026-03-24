package main

import (
	"fmt"
	"regexp"
	"strings"
)

// ProcessImportRecords applies the no-partial-insert rule, evaluating the entire payload via one transaction context.
func ProcessImportRecords(records []map[string]interface{}) error {
	if DB == nil {
		return fmt.Errorf("database connection pool is not initialized")
	}

	rows, err := DB.Query("SELECT target_key, is_required, regex_pattern FROM import_schemas")
	if err != nil {
		return fmt.Errorf("failed to fetch schema: %v", err)
	}
	defer rows.Close()

	type SchemaInfo struct {
		IsRequired   bool
		RegexPattern *string
	}
	schemaMap := make(map[string]SchemaInfo)
	for rows.Next() {
		var key string
		var info SchemaInfo
		if err := rows.Scan(&key, &info.IsRequired, &info.RegexPattern); err == nil {
			schemaMap[key] = info
		}
	}

	// 1. BEGIN TRANSACTION
	tx, err := DB.Begin()
	if err != nil {
		return fmt.Errorf("failed to begin database transaction: %v", err)
	}

	// Process all entries under the single transaction canopy
	for i, rec := range records {
		
		// Map Validation (avoiding ReDoS by using Go regexp engine)
		for key, info := range schemaMap {
			val, exists := rec[key]
			
			if info.IsRequired {
				if !exists || val == "" || val == nil {
					tx.Rollback()
					return fmt.Errorf("row %d missing required field %s", i+1, key)
				}
			}

			if info.RegexPattern != nil && exists && val != "" && val != nil {
				strVal := fmt.Sprintf("%v", val)
				matched, err := regexp.MatchString(*info.RegexPattern, strVal)
				if err != nil {
					tx.Rollback()
					return fmt.Errorf("invalid regex for %s: %v", key, err)
				}
				if !matched {
					tx.Rollback()
					return fmt.Errorf("row %d field %s does not match pattern", i+1, key)
				}
			}
		}

		err := InsertRecordTx(tx, rec)
		if err != nil {
			// ERROR -> ROLLBACK
			tx.Rollback()
			emailVal := "unknown"
			if e, ok := rec["email"].(string); ok && e != "" {
				emailVal = maskEmail(e)
			}
			titleVal := "unknown"
			if t, ok := rec["title"].(string); ok && t != "" {
				titleVal = maskName(t)
			}
			return fmt.Errorf("error processing record %d (email: %s | tag: %s): %v. Transaction rolled back completely", i+1, emailVal, titleVal, err)
		}
	}

	// 6. COMMIT
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("failed to commit batch transaction: %v", err)
	}

	return nil
}

// maskEmail securely anonymizes an email (e.g., john.doe@example.com -> j***e@example.com).
func maskEmail(e string) string {
	if len(e) <= 3 {
		return "***"
	}
	parts := strings.Split(e, "@")
	if len(parts) == 2 && len(parts[0]) > 2 {
		namePart := parts[0]
		maskedName := string(namePart[0]) + "***" + string(namePart[len(namePart)-1])
		return maskedName + "@" + parts[1]
	}
	return "***@***"
}

// maskName securely anonymizes a person's name (e.g., John Doe -> J*** D***).
func maskName(n string) string {
	if len(n) <= 2 {
		return "***"
	}
	parts := strings.Split(n, " ")
	for i, p := range parts {
		if len(p) > 1 {
			parts[i] = string(p[0]) + "***" + string(p[len(p)-1])
		} else {
			parts[i] = "*"
		}
	}
	return strings.Join(parts, " ")
}
