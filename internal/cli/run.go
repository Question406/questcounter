// Package cli handles process configuration, lifecycle and remote commands.
package cli

import (
	"errors"
	"flag"
	"fmt"
	"io/fs"
	"os"

	"github.com/Question406/questcounter/internal/command"
	"github.com/Question406/questcounter/internal/schema"
	"github.com/Question406/questcounter/licenses"
)

// Run executes a board command with the supplied site and current environment.
func Run(a []string, site fs.FS) error {
	if len(a) == 0 {
		a = []string{"serve"}
	}
	cmd := a[0]
	if cmd == "help" || cmd == "-h" || cmd == "--help" {
		if len(a) == 2 {
			return help(a[1])
		}
		return help("")
	}
	if len(a) == 2 && (a[1] == "-h" || a[1] == "--help") {
		return help(cmd)
	}
	if cmd == "version" || cmd == "--version" {
		return version()
	}
	if cmd == "completion" {
		if len(a) != 2 {
			return errors.New("usage: board completion bash|zsh|fish")
		}
		script, err := completion(a[1])
		fmt.Print(script)
		return err
	}
	cfg := loadConfig()
	cfg.site = site
	switch cmd {
	case "licenses":
		return printLicenses()
	case "tools":
		if len(a) == 1 {
			return printJSON(command.Tools())
		}
		if spec := command.Lookup(a[1]); spec != "" {
			fmt.Println(spec)
			return nil
		}
		return errors.New("unknown tool")
	case "get", "overview", "call", "status", "doctor":
		if cfg.url == "" {
			var err error
			cfg.addr, err = localAddress(cfg.dir)
			if err != nil {
				return err
			}
		}
		if cmd == "doctor" {
			return cfg.doctor()
		}
		return cfg.client(a)
	case "start", "serve", "stop", "backup", "restore", "import", "check":
	default:
		return errors.New("unknown command. Run board help")
	}
	flags := flag.NewFlagSet(cmd, flag.ContinueOnError)
	flags.StringVar(&cfg.addr, "addr", "", "IP:port")
	flags.StringVar(&cfg.dir, "data", cfg.dir, "persistent directory")
	flags.BoolVar(&cfg.paused, "paused", false, "pause scheduler")
	flags.BoolVar(&cfg.local, "local-hooks", false, "allow test hooks over HTTP on loopback")
	if err := flags.Parse(a[1:]); err != nil {
		return err
	}
	if cfg.addr == "" && (cmd == "serve" || cmd == "start") {
		var err error
		cfg.addr, err = localAddress(cfg.dir)
		if err != nil {
			return err
		}
	}
	if err := os.MkdirAll(cfg.dir, 0700); err != nil {
		return err
	}
	dbpath := cfg.databasePath()
	if (cmd == "backup" || cmd == "restore" || cmd == "import") && flags.NArg() != 1 {
		return errors.New("supply one file after flags")
	}
	switch cmd {
	case "backup":
		return schema.Board.Backup(dbpath, flags.Arg(0))
	case "restore":
		for _, ext := range []string{"", "-shm", "-wal", "-journal"} {
			if _, err := os.Lstat(dbpath + ext); !os.IsNotExist(err) {
				return errors.New("restore requires a fresh data directory")
			}
		}
		return schema.Board.Backup(flags.Arg(0), dbpath)
	case "start":
		return cfg.start(a[1:])
	case "stop":
		return cfg.stop()
	}
	return cfg.database(cmd, flags.Arg(0))
}

func printLicenses() error {
	files, err := licenses.Files.ReadDir(".")
	if err != nil {
		return err
	}
	for _, file := range files {
		b, err := licenses.Files.ReadFile(file.Name())
		if err != nil {
			return err
		}
		fmt.Printf("%s\n\n%s\n", file.Name(), b)
	}
	return nil
}
