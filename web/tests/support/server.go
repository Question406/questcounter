//go:build ignore

// Playwright builds this test host explicitly. Each child owns just one test's
// database, CLI claim directory and loopback listener.
package main

import (
	"context"
	"encoding/json"
	"io"
	"log"
	"net"
	"net/http/httptest"
	"os"
	"path/filepath"

	"github.com/Question406/questcounter/internal/httpapi"
	"github.com/Question406/questcounter/internal/schema"
	"github.com/Question406/questcounter/internal/tracker"
	"github.com/Question406/questcounter/web"
)

func main() {
	if err := run(); err != nil {
		log.Fatal(err)
	}
}

func run() error {
	dir, err := os.MkdirTemp("", "questcounter-browser-")
	if err != nil {
		return err
	}
	defer os.RemoveAll(dir)
	db, err := schema.Board.Open(filepath.Join(dir, "tracker.sqlite"), true)
	if err != nil {
		return err
	}
	defer db.Close()

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	events := new(httpapi.Events)
	board := tracker.New(db, tracker.Policy{LocalHooks: true, SharedDetailsOwner: "Kai"})
	host := httptest.NewUnstartedServer(httpapi.NewHandler(board, "", events, web.Dist()))
	host.Config.BaseContext = func(net.Listener) context.Context { return ctx }
	host.Start()
	defer host.Close()

	// Closing stdin also stops event streams if the Playwright worker exits.
	go func() {
		io.Copy(io.Discard, os.Stdin)
		cancel()
	}()
	if err := json.NewEncoder(os.Stdout).Encode(map[string]string{"url": host.URL, "dir": dir}); err != nil {
		return err
	}
	board.RunScheduler(ctx, events.Notify)
	return nil
}
