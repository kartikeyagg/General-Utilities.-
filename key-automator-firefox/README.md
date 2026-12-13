# Key Automator (Firefox extension)

Record key combinations and loop them with a toggle.

## Install
1. Firefox → `about:debugging#/runtime/this-firefox`
2. **Load Temporary Add-on** → pick `manifest.json` in this folder.

## Use
- Click the toolbar icon.
- **Record**: popup closes, press keys on the page, reopen popup → **Stop recording**. Timings become `wait` lines.
- Or type a script, e.g.:
  ```
  hold w        # w held down the whole loop
  press Space
  wait 2000
  press Shift
  ```
- **Save** it, then flip the **Loop** toggle (or press `Alt+Shift+L`).

Commands: `hold <key>`, `press <key>`, `down <key>`, `up <key>`, `wait <ms>`. Lines starting with `#` are comments.

## Limitation
Keys are sent as synthetic browser events (`isTrusted = false`). Most web pages/apps accept them; some games and sites ignore untrusted events.
