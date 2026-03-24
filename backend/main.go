package main

import (
	"fmt"
	"log"
	"net/http"
	"os"

	"github.com/gin-gonic/gin"
	"github.com/gin-contrib/sessions"
	"github.com/gin-contrib/sessions/cookie"
	"github.com/utrack/gin-csrf"
)

func MaxBytesMiddleware(n int64) gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, n)
		c.Next()
	}
}

func main() {
	InitDB()

	// Robust path resolution for whether it's run via `./bin/server` or `cd backend && go run .`
	frontendPath := "./frontend"
	if _, err := os.Stat(frontendPath); os.IsNotExist(err) {
		frontendPath = "../frontend"
	}
	
	uploadsPath := "./uploads"
	if _, err := os.Stat(uploadsPath); os.IsNotExist(err) {
		uploadsPath = "../uploads"
	}

	// Ensure uploads directory exists
	if err := os.MkdirAll(uploadsPath, 0755); err != nil {
		log.Printf("Warning: failed to create uploads directory: %v\n", err)
	}

	r := gin.Default()
	
	// 3. Security: MaxBytesReader (10MB limit)
	r.Use(MaxBytesMiddleware(10 << 20))

	// 3. Security: Sessions & CSRF
	store := cookie.NewStore([]byte("secret_key_for_sessions"))
	r.Use(sessions.Sessions("mysession", store))
	r.Use(csrf.Middleware(csrf.Options{
		Secret: "secret_key_for_csrf",
		ErrorFunc: func(c *gin.Context) {
			c.String(400, "CSRF token mismatch")
			c.Abort()
		},
	}))

	// Serve the frontend static files at /static
	r.Static("/static", frontendPath)

	// Serve the upload tool UI at /new
	r.StaticFile("/new", frontendPath+"/index.html")

	// The / route lists the files in the uploads directory
	r.GET("/", func(c *gin.Context) {
		files, err := os.ReadDir(uploadsPath)
		if err != nil {
			c.String(500, "Error reading uploads directory: "+err.Error())
			return
		}

		html := `
		<html>
		<head>
			<title>Uploads Manager</title>
			<style>
				body { font-family: sans-serif; padding: 2rem; background: #f8fafc; color: #0f172a; margin: 0; }
				.container { max-width: 800px; margin: 0 auto; }
				.header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 2rem; border-bottom: 1px solid #e2e8f0; padding-bottom: 1rem; }
				.title { display: flex; flex-direction: column; }
				.title h1 { margin: 0; font-size: 1.5rem; }
				.title p { margin: 0; color: #64748b; font-size: 0.875rem; margin-top: 0.25rem; }
				.btn { background: #4f46e5; color: white; text-decoration: none; padding: 0.5rem 1rem; border-radius: 6px; font-weight: 500; transition: background 0.2s; }
				.btn:hover { background: #4338ca; }
				ul { list-style: none; padding: 0; background: white; border-radius: 8px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); border: 1px solid #e2e8f0; }
				li { padding: 1rem; border-bottom: 1px solid #e2e8f0; display: flex; align-items: center; justify-content: space-between; }
				li:last-child { border-bottom: none; }
				a.file { color: #4f46e5; text-decoration: none; font-weight: 500;}
				a.file:hover { text-decoration: underline; }
				.empty { text-align: center; padding: 2rem; color: #64748b; }
			</style>
		</head>
		<body>
			<div class="container">
				<div class="header">
					<div class="title">
						<h1>Uploaded Files</h1>
						<p>Manage your past uploads or start a new import process.</p>
					</div>
					<a href="/new" class="btn">+ Add New Upload</a>
				</div>
				<ul>
		`
		if len(files) == 0 {
			html += `<li class="empty" style="display:block;">No old uploads found in the system.</li>`
		} else {
			for _, f := range files {
				if !f.IsDir() {
					html += fmt.Sprintf(`<li><a class="file" href="/uploads/%s">%s</a></li>`, f.Name(), f.Name())
				}
			}
		}
		html += `
				</ul>
			</div>
		</body>
		</html>
		`
		c.Header("Content-Type", "text/html")
		c.String(200, html)
	})

	// CSRF token provider route
	r.GET("/api/csrf", func(c *gin.Context) {
		c.JSON(200, gin.H{"csrf_token": csrf.GetToken(c)})
	})

	// Expose raw files if clicked on
	r.Static("/uploads", uploadsPath)

	// API Endpoints
	api := r.Group("/api")
	{
		api.GET("/schema", SchemaHandler)
		api.POST("/upload", UploadHandler)
		api.POST("/import", ImportHandler)
	}

	log.Println("Starting Server on :8101...")
	if err := r.Run(":8101"); err != nil {
		log.Fatal(err)
	}
}
