package tracker

import (
	"net/url"
	"os"
	"slices"
	"strings"
	"time"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/schedule"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
)

func migrateChannelTargets(q query) {
	for _, r := range q.Rows("SELECT id,spec FROM rule ORDER BY id") {
		s := decodeRule(r.Str("spec"))
		for _, target := range s.Webhooks {
			s.ChannelIDs = append(s.ChannelIDs, q.channelFor(target))
		}
		s.Webhooks = nil
		q.Run("UPDATE rule SET spec=? WHERE id=?", storage.JSON(s), r["id"])
		q.reconcile(r.Num("id"), q.resolved(s), false)
	}
	q.Run("UPDATE delivery SET channel_name=(SELECT name FROM channel WHERE channel.target=delivery.target) WHERE target<>'board'")
}

func (q query) channelFor(target string) int64 {
	if rows := q.Rows("SELECT id FROM channel WHERE target=?", target); len(rows) > 0 {
		return rows[0].Num("id")
	}
	u, e := url.Parse(target)
	validation.Require(e == nil && u.Host != "", 422, "hookFormat")
	return q.Run("INSERT INTO channel(name,target) VALUES(?,?)", u.Host+" · "+hash(target)[:10], target)
}

func validateHook(target string, local bool) {
	u, err := url.Parse(target)
	validation.Require(err == nil && len(target) <= 4096 && u.Hostname() != "" && u.User == nil && u.Fragment == "" && (u.Scheme == "https" || local && u.Scheme == "http"), 422, "hookFormat")
	validation.Require(validTarget(target, local), 422, "hookHost")
}

func (q query) saveChannel(a command.Input, local bool) storage.Row {
	name := validation.Text(a.Name, 80)
	target := strings.TrimSpace(a.URL)
	if a.ChannelID != 0 {
		old := q.One("SELECT * FROM channel WHERE id=?", a.ChannelID)
		validation.Version(a.Version, old.Num("version"))
		if target == "" {
			target = old.Str("target")
		}
		if !a.Enabled || target != old.Str("target") {
			q.Run("UPDATE delivery SET status='cancelled',last_result='cancelled',retry_at=NULL WHERE target=? AND status IN ('pending','sending')", old["target"])
		}
	}
	if a.Enabled || a.URL != "" || a.ChannelID == 0 {
		validateHook(target, local)
	}
	validation.Require(q.Number("SELECT count(*) FROM channel WHERE target=? AND id<>?", target, a.ChannelID) == 0, 422, "hookDuplicate")
	validation.Require(q.Number("SELECT count(*) FROM channel WHERE name=? AND id<>?", name, a.ChannelID) == 0, 422, "channelNameTaken")
	if a.ChannelID == 0 {
		return storage.Row{"id": q.Run("INSERT INTO channel(name,target,enabled) VALUES(?,?,?)", name, target, a.Enabled)}
	}
	q.Run("UPDATE channel SET name=?,target=?,enabled=?,version=version+1 WHERE id=?", name, target, a.Enabled, a.ChannelID)
	return storage.Row{"id": a.ChannelID}
}

func (q query) resolved(s schedule.Spec) schedule.Spec {
	for _, id := range s.ChannelIDs {
		c := q.One("SELECT target,enabled FROM channel WHERE id=?", id)
		if c.Num("enabled") == 1 {
			s.Webhooks = append(s.Webhooks, c.Str("target"))
		}
	}
	return s
}

func (q query) validateChannels(s *schedule.Spec, old schedule.Spec, local bool) {
	for _, raw := range s.Webhooks {
		for j, target := range q.resolved(old).Webhooks {
			if raw == mask(j, target) {
				raw = target
				break
			}
		}
		validateHook(raw, local)
		id := q.channelFor(raw)
		validation.Require(!slices.Contains(s.ChannelIDs, id), 422, "hookDuplicate")
		s.ChannelIDs = append(s.ChannelIDs, id)
	}
	s.Webhooks = nil
	validation.Require(s.Board || len(s.ChannelIDs) > 0, 422, "noTarget")
	validation.Require(len(s.ChannelIDs) <= 10, 422, "target")
	for j, id := range s.ChannelIDs {
		validation.Require(!slices.Contains(s.ChannelIDs[:j], id), 422, "hookDuplicate")
		c := q.One("SELECT * FROM channel WHERE id=?", id)
		if !slices.Contains(old.ChannelIDs, id) {
			validation.Require(c.Num("enabled") == 1, 422, "targetDisabled")
			validateHook(c.Str("target"), local)
		}
	}
	if s.ChannelIDs == nil {
		s.ChannelIDs = []int64{}
	}
}

func (q query) channels(local bool) storage.Row {
	list := q.Rows("SELECT * FROM channel ORDER BY name")
	for _, c := range list {
		target := c.Str("target")
		u, _ := url.Parse(target)
		delete(c, "target")
		c["host"] = u.Host
		c["allowed"] = validTarget(target, local)
		c["uses"] = q.Rows("SELECT r.id,r.title,p.name FROM rule r JOIN project p ON p.id=r.project_id JOIN json_each(r.spec,'$.channelIds') j ON j.value=? ORDER BY r.id", c["id"])
		c["defaults"] = q.Rows("SELECT p.name FROM project p JOIN json_each(p.defaults,'$.channelIds') j ON j.value=?", c["id"])
	}
	return storage.Row{"available": local || strings.TrimSpace(os.Getenv("TRACKER_WEBHOOK_HOSTS")) != "", "channels": list}
}

func (q query) ruleState(pid int64, a command.Input) storage.Row {
	q.requireEditableAlert(a.RuleID)
	r := q.One("SELECT * FROM rule WHERE project_id=? AND id=?", pid, a.RuleID)
	validation.Version(a.Version, r.Num("version"))
	var next any = r["nextAt"]
	if a.Enabled {
		validation.Require(!a.Archived, 422, "archived")
		s := decodeRule(r.Str("spec"))
		if s.TaskID != 0 {
			q.One("SELECT id FROM task WHERE id=? AND status<>'DONE' AND cancelled=0 AND due<>''", s.TaskID)
		}
		next = s.Occurrence(time.Now().Unix(), true)
	}
	if a.Archived {
		q.Run("UPDATE delivery SET status='cancelled',last_result='cancelled',retry_at=NULL WHERE rule_id=? AND status IN ('pending','sending')", a.RuleID)
	}
	q.Run("UPDATE rule SET suspended=0,enabled=?,archived=?,next_at=?,version=version+1 WHERE id=?", a.Enabled, a.Archived, next, a.RuleID)
	return storage.Row{"id": a.RuleID}
}

func (q query) deliveryAction(pid int64, a command.Input) storage.Row {
	d := q.One("SELECT d.*,r.enabled FROM delivery d JOIN rule r ON r.id=d.rule_id WHERE d.id=? AND r.project_id=? AND d.status='pending' AND d.target<>'board'", a.DeliveryID, pid)
	validation.Require(d.Num("attempts") == a.Attempts, 409, "conflict")
	if a.Status == "cancel" {
		q.cancelDelivery(a.DeliveryID)
	} else {
		validation.Require(a.Status == "retry" && d.Num("enabled") == 1, 422, "transition")
		q.Run("UPDATE delivery SET retry_at=unixepoch() WHERE id=?", a.DeliveryID)
	}
	return storage.Row{"ok": true}
}

func (q query) saveDefaults(p storage.Row, a command.Input, local bool) storage.Row {
	pid := p.Num("id")
	validation.Version(a.Version, p.Num("defaultsVersion"))
	validation.Require(a.Rule != nil, 422, "rule")
	targets := schedule.Spec{Board: a.Rule.Board, ChannelIDs: a.Rule.ChannelIDs}
	q.validateChannels(&targets, schedule.Spec{}, local)
	q.Run("UPDATE project SET defaults=?,defaults_version=defaults_version+1 WHERE id=?", storage.JSON(storage.Row{"board": targets.Board, "channelIds": targets.ChannelIDs}), pid)
	return storage.Row{"ok": true}
}
