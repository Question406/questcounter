# QuestCounter language packs and themes

## Language selection

The globe menu is available on both the sign-in page and the board. Choose English, Simplified Chinese or Traditional Chinese. Each browser origin saves its own preference. Another tab on the same origin picks up changes without navigating away from an open draft.

| Locale | Catalog | Original numeric setting |
| --- | --- | --- |
| `en` | [English](../web/src/locales/en.json) | `2` |
| `zh-CN` | [Simplified Chinese](../web/src/locales/zh-CN.json) | `0` |
| `zh-TW` | [Traditional Chinese](../web/src/locales/zh-TW.json) | `1` |

The web client reads `localStorage.lang`. New choices use locale codes. Existing numeric preferences remain readable. With no recognized choice, the app checks the browser's preferred languages in order. Chinese locales using Hant, TW, HK or MO select Traditional Chinese. Other Chinese locales select Simplified Chinese. The fallback is English.

The CLI reads `TRACKER_LANG`, then `LC_ALL`, `LC_MESSAGES` and `LANG` for `./board overview`. The browser and CLI can use different languages on the same server. Tool names, flags, log identifiers and API values remain stable.

## Translation keys and variables

1. Define a key in `en.json` and add its translations to both Chinese catalogs. Use complete sentences where the word order can change. Keep token names identical across catalogs.
2. Call `t("questComplete", { id: task.id })` for a message such as `Task #{id} completed`. Values are interpolated once and rendered as text. Leave project descriptions, task titles, notes and custom categories in the author's language.
3. Use `stamp` for instants, passing the reminder's time zone when needed. Use `dueDate` for a date without a time. It formats the calendar day in UTC so the viewer's offset cannot move a deadline. Weekday numbers follow the API, with Sunday at index 0.
4. Keep new accessibility labels, keyboard instructions, drag announcements and validation messages in the catalogs. Map stable API values to labels at the display boundary.
5. Run the checks below. TypeScript checks keys against the English catalog. `TestCatalogParity` compares all three sets of keys and variable names, including repeated variables and empty translations.

The browser imports the JSON files through [strings.ts](../web/src/locales/strings.ts). The [Go catalog package](../web/src/locales/catalog.go) embeds the same files for [CLI summaries](../internal/cli/locale.go) and [progress template checks](../internal/tracker/progress.go). Rebuild the web bundle and executable after editing a translation.

## Calendar and time zone labels

[Date fields](../web/src/ui/calendar.tsx) store calendar dates without applying the browser offset. Weekday, month and collapsed date labels use the selected locale. Shared [property pickers](../web/src/ui/property.tsx) use message keys for button labels and announce the current selection. Date and time fields accept numeric input independently of display language. [Time zone choices](../web/src/features/reminders/ZonePicker.tsx) use localized city names for common locations and retain the IANA identifier for search and storage. Other cities use the final part of that identifier. The display offset is evaluated at the next scheduled run. The [picker styles](../web/src/ui/pickers.css) define light, dark and high-contrast states.

## Progress titles and stored records

The new-entry form uses `progressPrefix` and a local ISO date for the title. The editor stores a separate `progressDate` for each progress entry. The overview orders published `CONVENTION` entries by this date, then ID. Upgrades and undated CLI submissions can infer the date from the original English and Chinese title formats. Drafts and decisions do not enter the progress summary.

The prefixes appear in persisted data. If a prefix changes, keep the old form in [the date parser](../internal/validation/fields.go) and extend [the mixed-language tests](../internal/tracker/locale_test.go). Changing the display language does not rewrite existing entries.

## Appearance settings

The sun and moon buttons select light and dark mode. The pressed button identifies the current setting. On a first visit the app reads `prefers-color-scheme`. It reuses the existing `layout.dark` preference alongside the card layout. Changing one setting preserves the others.

Keep the palettes in `:root` and `.dark` in [base.css](../web/src/styles/base.css). Check foregrounds, panels, inputs, focus rings, status colors and feedback in both themes. The root class, native color scheme and toast theme must agree.

## Build and verification

```sh
make build
go test -race ./...
go vet ./...
(cd web && npm test)
```

The Chrome tests cover first-visit preferences, old numeric settings, switching across tabs with an unsaved draft, sign-in controls, mobile layouts, date-only deadlines, reminders and publishing progress in both languages. Use a separate data directory for manual testing.
