package tracker

import (
	"encoding/json"
	"net/url"
	"os"
	"slices"
	"strings"
	"time"
)

func installChannels(q query) {
	q.exec(`CREATE TABLE channel(id INTEGER PRIMARY KEY, name TEXT UNIQUE NOT NULL COLLATE NOCASE, target TEXT UNIQUE NOT NULL, enabled INTEGER NOT NULL DEFAULT 1, version INTEGER NOT NULL DEFAULT 1);
 ALTER TABLE project ADD COLUMN defaults TEXT NOT NULL DEFAULT '{"board":true,"channelIds":[]}';
 ALTER TABLE project ADD COLUMN defaults_version INTEGER NOT NULL DEFAULT 1;
 ALTER TABLE rule ADD COLUMN archived INTEGER NOT NULL DEFAULT 0;
 ALTER TABLE delivery ADD COLUMN snooze_until INTEGER;
 ALTER TABLE delivery ADD COLUMN channel_name TEXT;
 CREATE INDEX delivery_rule ON delivery(rule_id,id);`)
	for _, r := range q.rows("SELECT id,spec FROM rule ORDER BY id") {
		s := decodeRule(r.str("spec"))
		for _, target := range s.Webhooks {
			s.ChannelIDs = append(s.ChannelIDs, q.channelFor(target))
		}
		s.Webhooks = nil
		q.exec("UPDATE rule SET spec=? WHERE id=?", encode(s), r["id"])
		q.reconcile(r.num("id"), q.resolved(s), false)
	}
	q.exec("UPDATE delivery SET channel_name=(SELECT name FROM channel WHERE channel.target=delivery.target) WHERE target<>'board'")
}
func encode(v any) string { b, e := json.Marshal(v); check(e); return string(b) }
func (q query) channelFor(target string) int64 {
	if rows := q.rows("SELECT id FROM channel WHERE target=?", target); len(rows) > 0 {
		return rows[0].num("id")
	}
	u, e := url.Parse(target)
	require(e == nil && u.Host != "", 422, "hookFormat")
	return q.exec("INSERT INTO channel(name,target) VALUES(?,?)", u.Host+" · "+hash(target)[:10], target)
}
func validateHook(target string, local bool) {
	u, err := url.Parse(target)
	require(err == nil && len(target) <= 4096 && u.Hostname() != "" && u.User == nil && u.Fragment == "" && (u.Scheme == "https" || local && u.Scheme == "http"), 422, "hookFormat")
	require(validTarget(target, local), 422, "hookHost")
}
func (q query) saveChannel(a args, local bool) row {
	name := text(a.Name, 80)
	target := strings.TrimSpace(a.URL)
	if a.ChannelID != 0 {
		old := q.one("SELECT * FROM channel WHERE id=?", a.ChannelID)
		version(a.Version, old.num("version"))
		if target == "" {
			target = old.str("target")
		}
		if !a.Enabled || target != old.str("target") {
			q.exec("UPDATE delivery SET status='cancelled',last_result='cancelled',retry_at=NULL WHERE target=? AND status IN ('pending','sending')", old["target"])
		}
	}
	if a.Enabled || a.URL != "" || a.ChannelID == 0 {
		validateHook(target, local)
	}
	require(q.number("SELECT count(*) FROM channel WHERE target=? AND id<>?", target, a.ChannelID) == 0, 422, "hookDuplicate")
	require(q.number("SELECT count(*) FROM channel WHERE name=? AND id<>?", name, a.ChannelID) == 0, 422, "channelNameTaken")
	if a.ChannelID == 0 {
		return row{"id": q.exec("INSERT INTO channel(name,target,enabled) VALUES(?,?,?)", name, target, a.Enabled)}
	}
	q.exec("UPDATE channel SET name=?,target=?,enabled=?,version=version+1 WHERE id=?", name, target, a.Enabled, a.ChannelID)
	return row{"id": a.ChannelID}
}
func (q query) resolved(s ruleSpec) ruleSpec {
	for _, id := range s.ChannelIDs {
		c := q.one("SELECT target,enabled FROM channel WHERE id=?", id)
		if c.num("enabled") == 1 {
			s.Webhooks = append(s.Webhooks, c.str("target"))
		}
	}
	return s
}
func (q query) validateChannels(s *ruleSpec, old ruleSpec, local bool) {
	for _, raw := range s.Webhooks {
		for j, target := range q.resolved(old).Webhooks {
			if raw == mask(j, target) {
				raw = target
				break
			}
		}
		validateHook(raw, local)
		id := q.channelFor(raw)
		require(!slices.Contains(s.ChannelIDs, id), 422, "hookDuplicate")
		s.ChannelIDs = append(s.ChannelIDs, id)
	}
	s.Webhooks = nil
	require(s.Board || len(s.ChannelIDs) > 0, 422, "noTarget")
	require(len(s.ChannelIDs) <= 10, 422, "target")
	for j, id := range s.ChannelIDs {
		require(!slices.Contains(s.ChannelIDs[:j], id), 422, "hookDuplicate")
		c := q.one("SELECT * FROM channel WHERE id=?", id)
		if !slices.Contains(old.ChannelIDs, id) {
			require(c.num("enabled") == 1, 422, "targetDisabled")
			validateHook(c.str("target"), local)
		}
	}
	if s.ChannelIDs == nil {
		s.ChannelIDs = []int64{}
	}
}
func (q query) channels(local bool) row {
	list := q.rows("SELECT * FROM channel ORDER BY name")
	for _, c := range list {
		target := c.str("target")
		u, _ := url.Parse(target)
		delete(c, "target")
		c["host"] = u.Host
		c["allowed"] = validTarget(target, local)
		c["uses"] = q.rows("SELECT r.id,r.title,p.name FROM rule r JOIN project p ON p.id=r.project_id JOIN json_each(r.spec,'$.channelIds') j ON j.value=? ORDER BY r.id", c["id"])
		c["defaults"] = q.rows("SELECT p.name FROM project p JOIN json_each(p.defaults,'$.channelIds') j ON j.value=?", c["id"])
	}
	return row{"available": local || strings.TrimSpace(os.Getenv("TRACKER_WEBHOOK_HOSTS")) != "", "channels": list}
}

func (q query) ruleState(pid int64, a args) row {
	q.requireEditableAlert(a.RuleID)
	r := q.one("SELECT * FROM rule WHERE project_id=? AND id=?", pid, a.RuleID)
	version(a.Version, r.num("version"))
	var next any = r["nextAt"]
	if a.Enabled {
		require(!a.Archived, 422, "archived")
		s := decodeRule(r.str("spec"))
		if s.TaskID != 0 {
			q.one("SELECT id FROM task WHERE id=? AND status<>'DONE' AND cancelled=0 AND due<>''", s.TaskID)
		}
		next = s.occurrence(time.Now().Unix(), true)
	}
	if a.Archived {
		q.exec("UPDATE delivery SET status='cancelled',last_result='cancelled',retry_at=NULL WHERE rule_id=? AND status IN ('pending','sending')", a.RuleID)
	}
	q.exec("UPDATE rule SET suspended=0,enabled=?,archived=?,next_at=?,version=version+1 WHERE id=?", a.Enabled, a.Archived, next, a.RuleID)
	return row{"id": a.RuleID}
}
func (q query) deliveryAction(pid int64, a args) row {
	d := q.one("SELECT d.*,r.enabled FROM delivery d JOIN rule r ON r.id=d.rule_id WHERE d.id=? AND r.project_id=? AND d.status='pending' AND d.target<>'board'", a.DeliveryID, pid)
	require(d.num("attempts") == a.Attempts, 409, "conflict")
	if a.Status == "cancel" {
		q.cancelDelivery(a.DeliveryID)
	} else {
		require(a.Status == "retry" && d.num("enabled") == 1, 422, "transition")
		q.exec("UPDATE delivery SET retry_at=unixepoch() WHERE id=?", a.DeliveryID)
	}
	return row{"ok": true}
}
func (q query) inbox(seen bool) []row {
	return q.rows("SELECT d.id,d.title,d.due,d.rule_id,r.project_id,coalesce(a.task_id,json_extract(r.spec,'$.taskId')) task_id FROM delivery d JOIN rule r ON d.rule_id=r.id LEFT JOIN task_alert a ON a.rule_id=r.id WHERE target='board' AND d.status='sent' AND seen=? AND snooze_until IS NULL ORDER BY d.id DESC", seen)
}
