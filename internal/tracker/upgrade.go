package tracker

import (
	"database/sql"
	"strconv"
)

// Each step upgrades one version. The transaction also covers new databases,
// so an interrupted upgrade never leaves a partially installed schema.
var upgrades = []func(query){
	func(q query) { q.exec(schema) },
	func(q query) {
		q.exec("CREATE TABLE creation (request_id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, result TEXT NOT NULL)")
	},
	installChannels,
	installTaskFields,
	installProgress,
	installPlanning,
	installTaskAlerts,
	installResources,
	installExperiments,
	installPublicationDates,
	installReports,
	installDrafts,
	installViews,
	installAttachments,
}

func upgrade(db *sql.DB, current int) error {
	if current == len(upgrades) {
		return nil
	}
	_, err := transaction(db, func(q query) any {
		for i := current; i < len(upgrades); i++ {
			upgrades[i](q)
			q.exec("PRAGMA user_version=" + strconv.Itoa(i+1))
		}
		return nil
	})
	return err
}
