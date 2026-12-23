# Key Automator (Firefox extension)

Record key combinations and loop them with a toggle.

## Install in Firefox

**Quick (temporary, removed when Firefox closes):**
1. Type `about:debugging#/runtime/this-firefox` in the address bar.
2. Click **Load Temporary Add-on…** → select `manifest.json` in this folder.
3. The Key Automator icon appears in the toolbar (if not, click the puzzle-piece 🧩 icon and pin it).
4. After editing the code, click **Reload** on the same page.

**Permanent:** regular Firefox only installs Mozilla-signed add-ons.
- Sign it yourself (free, unlisted): get API keys at addons.mozilla.org → *Developer Hub → Manage API Keys*, then
  `npx web-ext sign --channel=unlisted --api-key=<JWT issuer> --api-secret=<JWT secret>` in this folder.
  Install the resulting `.xpi` via `about:addons` → ⚙️ → **Install Add-on From File…**
- Or use Firefox Developer Edition / Nightly: set `xpinstall.signatures.required` to `false` in `about:config`,
  zip the folder contents (`zip -r key-automator.xpi . -x 'samples/*'`) and install the `.xpi` the same way.

## Sample scripts

Ready-made scripts are in [`samples/`](samples/). Paste one into the popup, name it, **Save**, then flip **Loop**.

| File | What it does |
|---|---|
| [`walk-jump-sprint.txt`](samples/walk-jump-sprint.txt) | Holds W forever, jumps, sprints with Shift for 560 ms, repeats |
| [`type-hello.txt`](samples/type-hello.txt) | Types `hello` + Enter every 2 s |
| [`key-tester.html`](samples/key-tester.html) | Test page: open it in Firefox to see which keys the macro sends and holds |

To try it: open `samples/key-tester.html` in Firefox (drag the file into a tab), click the page, start a loop and watch the log.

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
