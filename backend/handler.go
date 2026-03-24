package main

import (
	"fmt"
	"log"
	"net/http"
	"path/filepath"
	"regexp"

	"github.com/google/uuid"
	"github.com/gin-gonic/gin"
)

type SchemaResponse struct {
	ID           int     `json:"id"`
	TargetKey    string  `json:"target_key"`
	Label        string  `json:"label"`
	IsRequired   bool    `json:"is_required"`
	RegexPattern *string `json:"regex_pattern"`
}

type ImportPayload struct {
	Records []map[string]interface{} `json:"records"`
}

func SchemaHandler(c *gin.Context) {
	rows, err := DB.Query("SELECT id, target_key, label, is_required, regex_pattern FROM import_schemas")
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to query schemas"})
		return
	}
	defer rows.Close()

	var schemas []SchemaResponse
	for rows.Next() {
		var s SchemaResponse
		if err := rows.Scan(&s.ID, &s.TargetKey, &s.Label, &s.IsRequired, &s.RegexPattern); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to parse schemas"})
			return
		}
		schemas = append(schemas, s)
	}
	c.JSON(http.StatusOK, schemas)
}

func UploadHandler(c *gin.Context) {
	file, err := c.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "No file is received"})
		return
	}

	// generate UUID
	id := uuid.New().String()
	ext := filepath.Ext(file.Filename)
	if ext != ".csv" && ext != ".xlsx" && ext != ".xls" {
	    c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid extension"})
		return
	}

	// Validate MIME Magic numbers
	f, err := file.Open()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to read uploaded file"})
		return
	}
	defer f.Close()

	buffer := make([]byte, 512)
	_, err = f.Read(buffer)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to read file content"})
		return
	}

	contentType := http.DetectContentType(buffer)
	// Some CSV might just say text/plain or application/octet-stream, XLSX usually application/zip
	if contentType != "application/zip" && contentType != "text/plain" && contentType != "application/octet-stream" && contentType != "application/vnd.ms-excel" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "MIME Type validation failed. File may be compromised."})
		return
	}

	filename := id + ext
	if err := c.SaveUploadedFile(file, "./uploads/"+filename); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to save file"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "File uploaded successfully", "file_id": filename})
}

// ImportHandler maps receiving JSON to Domain Structures
func ImportHandler(c *gin.Context) {
	var payload ImportPayload

	if err := c.ShouldBindJSON(&payload); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid JSON format: " + err.Error()})
		return
	}

	if len(payload.Records) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Payload contains no records"})
		return
	}

	// 2. SERVER-SIDE STRICT VALIDATION & ReDOS Protection
	errorsList := ValidatePayloadSafely(payload.Records)
	if len(errorsList) > 0 {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "Data failed rigorous server-side validation checks.",
			"aborted": true,
			"details": errorsList,
		})
		return
	}

	log.Printf("Received %d validated records for processing\n", len(payload.Records))

	// Call the service layer asynchronously
	go func(records []map[string]interface{}) {
		err := ProcessImportRecords(records)
		if err != nil {
			log.Printf("Background import failed: %v", err)
		} else {
			log.Printf("Background import succeeded for %d records", len(records))
		}
	}(payload.Records)

	c.JSON(http.StatusAccepted, gin.H{"message": "Import processing started asynchronously!"})
}

// ValidatePayloadSafely extracts schemas inline to strictly test mapping before triggering MySQL writes
func ValidatePayloadSafely(records []map[string]interface{}) []string {
	rows, err := DB.Query("SELECT target_key, is_required, regex_pattern FROM import_schemas")
	if err != nil {
		return []string{"Fatal Application Error: Cannot load DB schemas to validate incoming payload."}
	}
	defer rows.Close()

	type SchemaRule struct {
		Key      string
		Required bool
		Regex    *regexp.Regexp
	}
	var rules []SchemaRule

	for rows.Next() {
		var key string
		var isReq bool
		var pattern *string
		if err := rows.Scan(&key, &isReq, &pattern); err == nil {
			var compiled *regexp.Regexp
			if pattern != nil && *pattern != "" {
				// Utilizes Go RE2: O(n) Time Complexity (Zero Catastrophic Backtracking)
				compiled, err = regexp.Compile(*pattern) 
				if err != nil {
					// Extremely malformed ReDoS triggers fallback to nil
					compiled = nil 
				}
			}
			rules = append(rules, SchemaRule{Key: key, Required: isReq, Regex: compiled})
		}
	}

	var errorsList []string

	for i, rec := range records {
		for _, rule := range rules {
			valIfc, exists := rec[rule.Key]
			strVal := fmt.Sprintf("%v", valIfc)
			
			// A. Test Mandatory enforcement
			if rule.Required && (!exists || strVal == "" || strVal == "<nil>") {
				errorsList = append(errorsList, fmt.Sprintf("Row %d: Missing required field '%s'", i+1, rule.Key))
				continue
			}
			
			// B. Enforce Strict Formatting
			if rule.Regex != nil && exists && strVal != "" && strVal != "<nil>" {
				if !rule.Regex.MatchString(strVal) {
					errorsList = append(errorsList, fmt.Sprintf("Row %d: Invalid integrity format for field '%s' ('%s')", i+1, rule.Key, strVal))
				}
			}
		}

		// Cap response verbosity safely
		if len(errorsList) > 50 {
			errorsList = append(errorsList, "...Too many structural errors detected. Abandoning trace.")
			break
		}
	}

	return errorsList
}
