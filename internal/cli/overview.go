package cli

import (
	"encoding/json"
	"fmt"
)

func printOverview(base string, data []byte) error {
	var list []struct {
		ID, Total         int
		Name, Description string
		Counts            map[string]int
		Latest            *struct{ Title, Content string }
	}
	if err := json.Unmarshal(data, &list); err != nil {
		return err
	}
	messages, err := overviewMessages()
	if err != nil {
		return err
	}
	fmt.Println("# QuestCounter " + messages.Overview)
	for _, p := range list {
		fmt.Printf("\n## [%s](%s/?project=%d)\n%s\n", p.Name, base, p.ID, p.Description)
		if p.Latest != nil {
			fmt.Printf("\n%s\n\n%s\n", p.Latest.Title, p.Latest.Content)
		}
		fmt.Printf("\n%s\n", messages.counts(p.Counts["DONE"], p.Total, p.Counts["BLOCKED"]))
	}
	return nil
}
