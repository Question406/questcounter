package cli

import (
	"errors"
	"flag"
	"fmt"
	"maps"
	"os"
	"slices"
	"strings"

	"github.com/Question406/questcounter/internal/command"
)

type usage struct{ args, summary string }

var commands = map[string]usage{
	"openapi":    {"", "Write the current OpenAPI document as JSON."},
	"help":       {"[command]", "Show available commands or help for one command."},
	"version":    {"", "Show local build metadata without contacting a server."},
	"doctor":     {"", "Check the configured board and database readiness without writing."},
	"completion": {"bash|zsh|fish", "Print shell completions for commands and tools."},
	"serve":      {"[options]", "Run the board in the foreground."},
	"start":      {"[options]", "Start a background board and log to board.log."},
	"stop":       {"[-data dir]", "Stop the local board using its control socket."},
	"status":     {"", "Read the connected server's health and version."},
	"overview":   {"", "List projects and published progress."},
	"tools":      {"[name]", "Show command names and accepted fields."},
	"get":        {"/api/path", "Read a board API endpoint."},
	"call":       {"name [json|-]", "Send a command. Omit JSON or use - to read standard input."},
	"backup":     {"[-data dir] file", "Save a verified local SQLite snapshot to a new file."},
	"restore":    {"[-data dir] file", "Restore a checked snapshot into a fresh local directory."},
	"check":      {"[-data dir]", "Check integrity and foreign keys in the local database."},
	"import":     {"[-data dir] file", "Load an export into an empty local board."},
	"licenses":   {"", "Print the project license and third-party notices."},
}

func help(name string) error {
	if name == "" {
		fmt.Print("QuestCounter\n\nUsage: board [--config file] <command> [arguments]\n\n")
		for _, key := range slices.Sorted(maps.Keys(commands)) {
			fmt.Printf("  %-13s%s\n", key, commands[key].summary)
		}
		fmt.Println("\nRun board help <command> for details.")
		return nil
	}
	info, ok := commands[name]
	if !ok {
		return errors.New("unknown command. Run board help")
	}
	fmt.Printf("Usage: board %s\n\n%s\n", strings.TrimSpace(name+" "+info.args), info.summary)
	if name == "serve" || name == "start" {
		fs := flag.NewFlagSet(name, flag.ContinueOnError)
		fs.SetOutput(os.Stdout)
		fs.String("addr", "", addressHelp)
		fs.String("data", "", "persistent directory")
		new(config).serviceFlags(fs)
		fs.PrintDefaults()
	}
	return nil
}

func completion(shell string) (string, error) {
	names := strings.Join(slices.Sorted(maps.Keys(commands)), " ")
	ops := strings.Join(slices.Sorted(maps.Keys(command.Tools())), " ")
	switch shell {
	case "bash":
		return fmt.Sprintf(`_board_complete() {
  local words=''
  case "$COMP_CWORD" in
    1) words='%s' ;;
    2) case "${COMP_WORDS[1]}" in
         call|tools) words='%s' ;;
         completion) words='bash zsh fish' ;;
       esac ;;
  esac
  COMPREPLY=( $(compgen -W "$words" -- "${COMP_WORDS[COMP_CWORD]}") )
}
complete -F _board_complete board questcounter
`, names, ops), nil
	case "zsh":
		return fmt.Sprintf(`#compdef board questcounter
_board_complete() {
  if (( CURRENT == 2 )); then
    compadd -- %s
  elif (( CURRENT == 3 )); then
    case "$words[2]" in
      call|tools) compadd -- %s ;;
      completion) compadd -- bash zsh fish ;;
    esac
  fi
}
compdef _board_complete board questcounter
`, names, ops), nil
	case "fish":
		return fmt.Sprintf(`complete -c board -f -n '__fish_use_subcommand' -a '%s'
complete -c board -f -n '__fish_seen_subcommand_from call tools' -a '%s'
complete -c board -f -n '__fish_seen_subcommand_from completion' -a 'bash zsh fish'
complete -c questcounter -w board
`, names, ops), nil
	}
	return "", errors.New("choose bash, zsh or fish")
}
