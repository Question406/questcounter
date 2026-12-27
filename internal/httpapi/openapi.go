package httpapi

import (
	"reflect"
	"strings"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/tracker"
)

type document = map[string]any

// OpenAPI derives the write surface from the same operations and input types
// used by the CLI. Descriptions specify the fields used by each operation.
func OpenAPI() document {
	paths := document{}
	for _, route := range reads {
		path, query, _ := strings.Cut(route[0], "?")
		var params []document
		for _, segment := range strings.Split(path, "/") {
			if strings.HasPrefix(segment, "{") {
				params = append(params, parameter("path", strings.Trim(segment, "{}"), true))
			}
		}
		for _, field := range strings.Fields(query) {
			params = append(params, parameter("query", strings.TrimSuffix(field, "!"), strings.HasSuffix(field, "!")))
		}
		schema := document{}
		media := "application/json"
		switch path {
		case "health", "health/ready":
			schema = document{"$ref": "#/components/schemas/Health"}
		case "attachments/{id}":
			media = "application/octet-stream"
			schema = document{"type": "string", "format": "binary"}
		case "events":
			media = "text/event-stream"
			schema = document{"type": "string"}
		}
		res := responses("200", media, schema)
		if path == "health/ready" {
			res["503"] = document{"description": "Board database unavailable"}
		}
		op := document{"summary": route[1], "responses": res}
		if len(params) > 0 {
			op["parameters"] = params
		}
		paths["/api/"+path] = document{"get": op}
	}
	post := func(path, summary string, body document, params ...document) {
		params = append(params, document{"name": "X-Tracker", "in": "header", "required": true, "schema": document{"type": "string", "enum": []string{"1"}}})
		code := "200"
		if path == "attachments" {
			code = "201"
		}
		op := document{"summary": summary, "parameters": params, "responses": responses(code, "application/json", document{})}
		if body != nil {
			op["requestBody"] = document{"required": true, "content": body}
		}
		paths["/api/"+path] = document{"post": op}
	}
	post("session", "Create a browser session using a bearer token", nil)
	post("attachments", "Store up to 10 MiB of raw file data", document{"application/octet-stream": document{"schema": document{"type": "string", "format": "binary"}}}, parameter("query", "name", true))
	for name, fields := range command.Tools() {
		post("call/"+name, name, document{"application/json": document{"schema": document{"$ref": "#/components/schemas/Input"}}})
		op := paths["/api/call/"+name].(document)["post"].(document)
		op["operationId"] = name
		op["description"] = fields
	}
	return document{
		"openapi":  "3.0.3",
		"info":     document{"title": tracker.Product + " board API", "version": tracker.Release, "description": "Loopback boards may run without authentication. Protected boards require a bearer token or session cookie. Writes require X-Tracker: 1."},
		"paths":    paths,
		"security": []document{{"bearer": []string{}}, {"session": []string{}}, {}},
		"components": document{
			"securitySchemes": document{"bearer": document{"type": "http", "scheme": "bearer"}, "session": document{"type": "apiKey", "in": "cookie", "name": "pt_session"}},
			"schemas": document{
				"Input":  wireSchema(reflect.TypeFor[command.Input]()),
				"Health": document{"type": "object", "required": []string{"name", "version", "paused"}, "properties": document{"name": document{"type": "string"}, "version": document{"type": "string"}, "paused": document{"type": "boolean"}}},
			},
		},
	}
}

func responses(code, media string, schema document) document {
	return document{code: document{"description": "Success", "content": document{media: document{"schema": schema}}},
		"default": document{"description": "Request failed", "content": document{"application/json": document{"schema": document{"type": "object", "properties": document{"error": document{"type": "string"}}}}}}}
}

func parameter(in, name string, required bool) document {
	schema := document{"type": "string"}
	switch name {
	case "project", "task", "draft", "limit", "projectId", "taskId", "knowledgeId", "experimentId":
		schema = document{"type": "integer", "minimum": 1}
	case "start", "end":
		schema["format"] = "date"
	}
	return document{"in": in, "name": name, "required": required, "schema": schema}
}

func wireSchema(t reflect.Type) document {
	switch t.Kind() {
	case reflect.Pointer:
		s := wireSchema(t.Elem())
		s["nullable"] = true
		return s
	case reflect.Slice:
		return document{"type": "array", "items": wireSchema(t.Elem())}
	case reflect.Struct:
		fields := document{}
		for i := 0; i < t.NumField(); i++ {
			f := t.Field(i)
			name, _, _ := strings.Cut(f.Tag.Get("json"), ",")
			if name == "-" || !f.IsExported() {
				continue
			}
			if name == "" {
				name = strings.NewReplacer("IDs", "Ids", "ID", "Id", "URL", "Url", "GPU", "Gpu").Replace(f.Name)
				name = strings.ToLower(name[:1]) + name[1:]
			}
			fields[name] = wireSchema(f.Type)
		}
		return document{"type": "object", "properties": fields, "additionalProperties": false}
	case reflect.Int, reflect.Int64:
		return document{"type": "integer", "format": "int64"}
	case reflect.Float64:
		return document{"type": "number"}
	case reflect.Bool:
		return document{"type": "boolean"}
	case reflect.String:
		return document{"type": "string"}
	default:
		panic("unsupported API input type: " + t.String())
	}
}

// A trailing exclamation mark identifies a required query parameter.
var reads = [][2]string{
	{"health", "Process liveness"}, {"health/ready", "Board database readiness"}, {"openapi.json", "OpenAPI document"},
	{"events", "Stream board changes"}, {"attachments/{id}", "Download an attachment"},
	{"draft?key!", "Read a synced draft"}, {"channels", "List delivery channels"},
	{"weekly?project draft timezone", "Read a weekly report"}, {"project-health?timezone", "Read project health"},
	{"calendar?start! end! timezone", "Read calendar events"}, {"search?q!", "Search board records"},
	{"projects", "List projects"}, {"snapshot?project task", "Read a board snapshot"},
	{"projects/{projectId}/timeline?timezone", "Read the project timeline"},
	{"projects/{projectId}/experiments", "List experiments"}, {"projects/{projectId}/experiments/{experimentId}", "Read experiment revisions"},
	{"projects/{projectId}/resources", "List resources"}, {"projects/{projectId}/board", "Read the task board"},
	{"projects/{projectId}/reminders", "List reminders"}, {"projects/{projectId}/dependencies", "Read the dependency graph"},
	{"projects/{projectId}/knowledge?status query limit", "List knowledge entries"}, {"projects/{projectId}/knowledge/{knowledgeId}", "Read a knowledge entry"},
	{"projects/{projectId}/tasks/{taskId}", "Read task details"}, {"projects/{projectId}/tasks/{taskId}/history", "Read task history"},
}
