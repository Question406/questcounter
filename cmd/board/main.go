package main

import (
	"github.com/Question406/questcounter/internal/cli"
	"log"
	"os"
	"syscall"
)

func main() {
	syscall.Umask(0077)
	if err := cli.Run(os.Args[1:]); err != nil {
		log.Fatal(err)
	}
}
