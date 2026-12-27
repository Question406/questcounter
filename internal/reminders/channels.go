package reminders

import (
	"net/url"
	"os"
	"slices"
	"strings"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/schedule"
	"github.com/Question406/questcounter/internal/storage"
	"github.com/Question406/questcounter/internal/validation"
)

// MigrateChannelTargets replaces inline destinations with shared channels in schema step 3.
func MigrateChannelTargets(q storage.Tx) {
	for _, r := range q.Rows("SELECT id,spec FROM rule ORDER BY id") {
		s := DecodeRule(r.Str("spec"))
		for _, target := range s.Webhooks {
			s.ChannelIDs = append(s.ChannelIDs, channelFor(q, target))
		}
		s.Webhooks = nil
		q.Run("UPDATE rule SET spec=? WHERE id=?", storage.JSON(s), r["id"])
		reconcile(q, r.Num("id"), resolved(q, s), false)
	}
	q.Run("UPDATE delivery SET channel_name=(SELECT name FROM channel WHERE channel.target=delivery.target) WHERE target<>'board'")
}

func channelFor(q storage.Tx, target string) int64 {
	if rows := q.Rows("SELECT id FROM channel WHERE target=?", target); len(rows) > 0 {
		return rows[0].Num("id")
	}
	u, e := url.Parse(target)
	validation.Require(e == nil && u.Host != "", 422, "hookFormat")
	return q.Run("INSERT INTO channel(name,target) VALUES(?,?)", u.Host+" · "+storage.Fingerprint(target)[:10], target)
}

// SaveChannel cancels outstanding sends when a destination changes or is disabled.
func SaveChannel(q storage.Tx, a command.Input, local bool) storage.Row {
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

func resolved(q storage.Tx, s schedule.Spec) schedule.Spec {
	for _, id := range s.ChannelIDs {
		c := q.One("SELECT target,enabled FROM channel WHERE id=?", id)
		if c.Num("enabled") == 1 {
			s.Webhooks = append(s.Webhooks, c.Str("target"))
		}
	}
	return s
}

func validateChannels(q storage.Tx, s *schedule.Spec, old schedule.Spec, local bool) {
	for _, raw := range s.Webhooks {
		for j, target := range resolved(q, old).Webhooks {
			if raw == mask(j, target) {
				raw = target
				break
			}
		}
		validateHook(raw, local)
		id := channelFor(q, raw)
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

// Channels returns host names and rule references without exposing destination URLs.
func Channels(q storage.Tx, local bool) storage.Row {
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

// SaveDefaults updates the channel selection for new reminders in a project.
func SaveDefaults(q storage.Tx, p storage.Row, a command.Input, local bool) storage.Row {
	pid := p.Num("id")
	validation.Version(a.Version, p.Num("defaultsVersion"))
	validation.Require(a.Rule != nil, 422, "rule")
	targets := schedule.Spec{Board: a.Rule.Board, ChannelIDs: a.Rule.ChannelIDs}
	validateChannels(q, &targets, schedule.Spec{}, local)
	q.Run("UPDATE project SET defaults=?,defaults_version=defaults_version+1 WHERE id=?", storage.JSON(storage.Row{"board": targets.Board, "channelIds": targets.ChannelIDs}), pid)
	return storage.Row{"ok": true}
}
