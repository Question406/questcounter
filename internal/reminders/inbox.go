package reminders

import (
	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
)

// UpdateInbox marks deliveries read or postpones a single board notification.
func UpdateInbox(q storage.Tx, op string, a command.Input) storage.Row {
	switch op {
	case "read_all":
		for _, id := range a.DeliveryIDs {
			q.Run("UPDATE delivery SET seen=1 WHERE id=? AND target='board' AND status='sent' AND snooze_until IS NULL", id)
		}

	case "snooze":
		validation.Require(a.Minutes > 0 && a.Minutes <= 10080, 422, "date")
		q.Run("UPDATE delivery SET snooze_until=unixepoch()+?,seen=0 WHERE id=? AND target='board' AND status='sent'", 60*a.Minutes, a.DeliveryID)

	case "read_delivery":
		q.Run("UPDATE delivery SET seen=1,snooze_until=NULL WHERE id=? AND target='board' AND status='sent' AND rule_id IN (SELECT id FROM rule WHERE project_id=?)", a.DeliveryID, a.ProjectID)
	}
	return storage.Row{"ok": true}
}

// Inbox lists visible board deliveries, excluding snoozed items.
func Inbox(q storage.Tx, seen bool) []storage.Row {
	return q.Rows("SELECT d.id,d.title,d.due,d.rule_id,r.project_id,coalesce(a.task_id,json_extract(r.spec,'$.taskId')) task_id FROM delivery d JOIN rule r ON d.rule_id=r.id LEFT JOIN task_alert a ON a.rule_id=r.id WHERE target='board' AND d.status='sent' AND seen=? AND snooze_until IS NULL ORDER BY d.id DESC", seen)
}
