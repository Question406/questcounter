package main

import (
	"log"
	"os"
	"syscall"

	"github.com/Question406/questcounter/internal/cli"
	"github.com/Question406/questcounter/web"
)

func main() {
	syscall.Umask(0077)
	if err := cli.Run(os.Args[1:], web.Dist()); err != nil {
		log.Fatal(err)
	}
}
