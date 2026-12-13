# Key Automator (Firefox extension)

Record key combinations and loop them with a toggle.

## Install
1. Firefox → `about:debugging#/runtime/this-firefox`
2. **Load Temporary Add-on** → pick `manifest.json` in this folder.

## Use
- Click the toolbar icon.
- **Record**: click **● Record** (toolbar shows a red `REC` badge), click inside the page, press your keys, then reopen the popup → **■ Stop recording** (or press `Alt+Shift+R` to start/stop without the popup). Timings become `wait` lines. **Save** it.
- Or type a script, e.g.:
  ```
  hold w        # w held down the whole loop
  press Space
  wait 2000
  hold Shift 3s # hold Shift for 3 seconds, then release
  ```
- Flip the **Loop** toggle (or press `Alt+Shift+L`). A green `ON` badge shows while looping.
- Shortcuts can be changed in `about:addons` → ⚙️ → **Manage Extension Shortcuts**.

## Troubleshooting
- Errors appear in red in the popup. Recording/looping can't run on `about:` pages or addons.mozilla.org.
- "No keys were captured": click inside the page first so it has keyboard focus.

Commands:

| Command | Meaning |
|---|---|
| `hold <key>` | keep key down for the whole loop |
| `hold <key> <time>` | hold key for that long, then release (e.g. `hold Shift 3s`, `hold Shift 2500`, `hold Shift 1.5s`) |
| `press <key>` | tap a key |
| `down <key>` / `up <key>` | press / release separately |
| `wait <time>` | pause; `2000`, `2000ms` or `2s` |
 Lines starting with `#` are comments.

## Limitation
Keys are sent as synthetic browser events (`isTrusted = false`). Most web pages/apps accept them; some games and sites ignore untrusted events.
