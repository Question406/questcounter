package undo

// Only explicit columns participate. Credentials, workflow transitions,
// evidence, outbound sends and publication are never rewound. The journal
// lives on the server's single SQLite connection and expires on restart.
var fieldsByTable = map[string]string{
	"task":              "id project_id title description category sort_order position assignee due status planned_owner cancelled plan_date plan_end day_pinned day_order version updated_at",
	"check_item":        "id task_id title checked",
	"task_dependency":   "id task_id depends_on_task_id created_at",
	"project":           "id name normalized_name description status version icon color",
	"rule":              "id project_id title spec enabled next_at suspended archived version",
	"task_alert":        "rule_id task_id person subject follow_at closed",
	"delivery":          "id status attempts seen snooze_until",
	"resource":          "id project_id name kind url pinned version updated_at",
	"saved_view":        "id project_id name filter version",
	"project_knowledge": "id project_id kind title content source_task_id progress_date review_date supersedes status revision",
	"experiment":        "id project_id source_task_id title day hypothesis configuration baseline metrics criteria results gpu gpu_hours wandb conclusion next_step archived version updated_at",
	"weekly_draft":      "id scope end_day content version updated_at",
}

func tablesFor(op string) string {
	switch op {
	case "update_project", "create_project":
		return "project"
	case "save_view", "delete_view":
		return "saved_view"
	case "save_experiment", "archive_experiment":
		return "experiment"
	case "save_resource", "delete_resource":
		return "resource"
	case "save_weekly":
		return "weekly_draft"
	case "submit_knowledge_draft", "update_draft":
		return "project_knowledge"
	case "read_all", "read_delivery", "snooze":
		return "delivery"
	case "save_rule", "rule_state":
		return "rule delivery"
	case "save_check_item", "delete_check_item":
		return "task check_item"
	case "move_plans", "plan_task", "prioritize_task", "move_task":
		return "task"
	case "create_tasks", "set_task_dependencies":
		return "task task_dependency"
	case "quick_add", "batch_tasks", "update_task_details", "restore_task", "cancel_task", "save_followup", "resolve_followup":
		return "task task_dependency rule task_alert delivery"
	}
	return ""
}
