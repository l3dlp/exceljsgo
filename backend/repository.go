package main

import (
	"database/sql"
	"fmt"
)

// InsertRecordTx handles multi-table insert for a single record using an existing transaction.
func InsertRecordTx(tx *sql.Tx, rec map[string]interface{}) error {
	// 1. Extract core fields for cards table
	title := ""
	if t, ok := rec["title"].(string); ok {
		title = t
	} else {
		// fallback to legacy names if present
		fn, _ := rec["first_name"].(string)
		ln, _ := rec["last_name"].(string)
		if fn != "" || ln != "" {
			title = fn
			if ln != "" {
				title += " " + ln
			}
		}
	}
	
	email := ""
	if e, ok := rec["email"].(string); ok {
		email = e
	}

	// Implicitly uses Prepared Statements via placeholders (?)
	res, err := tx.Exec("INSERT INTO cards (title, email) VALUES (?, ?)", title, email)
	if err != nil {
		return fmt.Errorf("failed to insert card: %v", err)
	}

	// 2. Safely GET LAST INSERT ID
	cardID, err := res.LastInsertId()
	if err != nil {
		return fmt.Errorf("failed to retrieve last insert id: %v", err)
	}

	// 3. Insert into card_meta and dynamically evaluate tags
	tags := []string{"imported"}
	
	for key, val := range rec {
		// skip core fields and legacy fields
		if key == "title" || key == "email" || key == "first_name" || key == "last_name" {
			continue
		}
		
		strVal := fmt.Sprintf("%v", val)
		if strVal == "" || strVal == "<nil>" {
			continue
		}

		if _, err := tx.Exec("INSERT INTO card_meta (id_card, `key`, `value`) VALUES (?, ?, ?)", cardID, key, strVal); err != nil {
			return fmt.Errorf("failed to insert meta %s: %v", key, err)
		}

		if key == "company" {
			tags = append(tags, "has_company")
		}
	}

	// 4. Insert into card_tags (Dynamic tag assignment)
	for _, t := range tags {
		if _, err := tx.Exec("INSERT INTO card_tags (id_card, tag) VALUES (?, ?)", cardID, t); err != nil {
			return fmt.Errorf("failed to insert tag %s: %v", t, err)
		}
	}

	return nil
}
