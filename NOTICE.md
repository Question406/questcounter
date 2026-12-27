# QuestCounter artwork and third-party notices

QuestCounter uses the [MIT License](LICENSE). The following notices apply to third-party components.

QuestCounter's logo and quest artwork are original to this project. The name refers to the quest counter in *Monster Hunter*. QuestCounter is independent of the publisher and uses no logos, characters, artwork or interface assets from that series.

- **[Dice UI Kanban](https://www.diceui.com/r/kanban.json)** by Sadman Sakib (2024). The [board drag controls](web/src/features/board/drag/) adapt its keyboard navigation, collision detection and localized screen reader announcements to fixed task lanes. [MIT license](licenses/LICENSE-dice).
- **[shadcn/ui](https://github.com/shadcn-ui/ui)** by shadcn (2023). The Button, Badge, Dialog, Dropdown Menu, Input, Label, Sheet and Textarea components under `web/src/ui/` use New York v4 with adapted imports, localized close buttons and theme styles. [MIT license](licenses/LICENSE-shadcn).
- **[Production dependency notices](licenses/DEPENDENCIES.txt)** include Go, modernc.org/sqlite, React, Zustand, Radix UI, dnd-kit and Lucide. See [all license texts](licenses/) or run `./board licenses` to inspect the embedded notices. After dependency upgrades, build the project and run `python3 scripts/notices.py` to refresh them.
