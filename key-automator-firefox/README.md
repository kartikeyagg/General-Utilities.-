# Key Automator (Firefox extension)

Record key combinations and loop them with a toggle.

## Install
1. Firefox → `about:debugging#/runtime/this-firefox`
2. **Load Temporary Add-on** → pick `manifest.json` in this folder.

## Use
- Click the toolbar icon.
- **Record**: click **● Record** (toolbar shows a red `REC` badge), click inside the page, press your keys, then reopen the popup → **■ Stop recording** (or press the record shortcut to start/stop without the popup). Timings become `wait` lines, longer presses become `hold`. **Save** it.
- Or type a script, e.g.:
  ```
  hold w        # w held down the whole loop
  press Space
  wait 2000
  hold Shift 3s # Shift held 3s in parallel (w stays held too)
  wait 3s       # pause until Shift is released
  ```
- Flip the **Loop** toggle, or press the loop shortcut — **same keys start and stop**. A green `ON` badge shows while looping. The shortcut plays the **saved** selected macro.

## Shortcuts

| Action | macOS | Windows / Linux |
|---|---|---|
| Loop start / stop | `Control+Shift+9` (real Control, not Cmd) | `Alt+Shift+9` |
| Record start / stop | `Control+Shift+8` | `Alt+Shift+8` |

Chosen because Firefox doesn't use them. The popup footer shows the keys actually assigned.
- Shortcuts can be changed in `about:addons` → ⚙️ → **Manage Extension Shortcuts**.

## Troubleshooting
- Errors appear in red in the popup. Recording/looping can't run on `about:` pages or addons.mozilla.org.
- Shortcut does nothing / shows "not set": another add-on took it — reassign in `about:addons` → ⚙️ → **Manage Extension Shortcuts**. After upgrading, remove and re-load the temporary add-on so new default keys apply.
- "No keys were captured": click inside the page first so it has keyboard focus.

## Commands

| Command | Meaning |
|---|---|
| `hold <key>` | keep key pressed for the whole loop |
| `hold <key> <time>` | keep key pressed for that long, then release |
| `press <key>` | tap a key |
| `wait <time>` | pause; `2000`, `2000ms` or `2s` |

**Holds run in parallel.** A `hold` never pauses the script: the next line runs immediately while the key stays down, so held keys combine with what follows:

```
hold w          # w held all the time
hold Shift 1s   # Shift down for 1s, in parallel
press a         # sent as Shift+A (while w is still held)
wait 3s         # add a wait if you want the script to pause
```
**Looping:** there is no delay between lines, and none between the last line and the first — the next round starts instantly. `hold w` (no time) stays down across rounds. Add `wait` at the end if you want a gap. A `press` takes ~30 ms (key down → key up).

Example — always hold W; Space, 350 ms, Shift for 560 ms, repeat:
```
hold w
press Space
wait 350ms
hold Shift 560ms
wait 560ms
```

Recording produces the same format: quick taps become `press`, longer presses become `hold <key> <ms>`.

## Limitation
Keys are sent as synthetic browser events (`isTrusted = false`). Most web pages/apps accept them; some games and sites ignore untrusted events.
