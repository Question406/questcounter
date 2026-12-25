# QuestCounter artwork and third-party notices

QuestCounter's logo and quest artwork are original to this project. The name refers to the quest counter in *Monster Hunter*. QuestCounter is independent of the publisher and uses no logos, characters, artwork or interface assets from that series.

- **AI Project Board** by Daniel Huang (2026). The workflow and H2 field mapping draw on the [Question406 fork at bee17b3](https://github.com/Question406/AIProjectDashboard/tree/bee17b3). The legacy JAR, databases and administrator credentials are excluded. [MIT license](licenses/LICENSE-AIProjectDashboard).
- **[Dice UI Kanban](https://www.diceui.com/r/kanban.json)** by Sadman Sakib (2024). The registry component in `web/src/ui/kanban.tsx` has local utility imports, vertical sorting, keyboard navigation, cancellation outside a column and localized screen reader announcements. [MIT license](licenses/LICENSE-dice).
- **[shadcn/ui](https://github.com/shadcn-ui/ui)** by shadcn (2023). The Button, Badge, Dialog, Dropdown Menu, Input, Label, Sheet and Textarea components under `web/src/ui/` use New York v4 with adapted imports, localized close buttons and theme styles. [MIT license](licenses/LICENSE-shadcn).
- **[Production dependency notices](licenses/DEPENDENCIES.txt)** include Go, modernc.org/sqlite, React, Zustand, Radix UI, dnd-kit and Lucide. Run `./board licenses` to inspect the embedded notices. After dependency upgrades, build the project and run `python3 scripts/notices.py` to refresh them.
