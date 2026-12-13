// Owns recording state (so it works across frames and popup close/reopen)
// and routes play/stop to the active tab, injecting the content script if needed.
let rec = { on: false, tabId: null, events: [], last: 0 };

async function activeTab() {
  return (await browser.tabs.query({ active: true, currentWindow: true }))[0];
}

// Tabs opened before the extension was loaded have no content script: inject it.
async function ensureInjected(tabId) {
  try {
    if (await browser.tabs.sendMessage(tabId, { action: "ping" }, { frameId: 0 })) return true;
  } catch {}
  try {
    await browser.tabs.executeScript(tabId, { file: "content.js", allFrames: true, runAt: "document_start" });
    return true;
  } catch {
    return false; // about:, addons.mozilla.org, view-source etc. are off limits
  }
}

function badge(text, color) {
  browser.browserAction.setBadgeText({ text });
  if (color) browser.browserAction.setBadgeBackgroundColor({ color });
}

// Recorded events -> script. Quick taps become "press"; anything held longer
// becomes "hold <key> <ms>" (runs in the background, like the real key).
function toScript(evts) {
  let t = 0;
  const ev = evts.map((e) => ({ ...e, t: (t += e.gap) }));
  const out = [];
  let last = null; // time of the previous emitted step
  for (let i = 0; i < ev.length; i++) {
    const e = ev[i];
    if (e.type !== "keydown") continue;
    const upIdx = ev.findIndex((u, j) => j > i && u.type === "keyup" && u.key === e.key);
    const dur = (upIdx === -1 ? ev[ev.length - 1].t : ev[upIdx].t) - e.t;
    if (last !== null && e.t - last > 40) out.push("wait " + (e.t - last));
    const quickTap = dur < 250 && upIdx === i + 1;
    out.push(quickTap ? "press " + e.key : `hold ${e.key} ${Math.max(dur, 50)}`);
    last = e.t;
  }
  if (ev.length && last !== null && ev[ev.length - 1].t - last > 40) out.push("wait " + (ev[ev.length - 1].t - last));
  return out.join("\n");
}

async function startRecord() {
  const tab = await activeTab();
  if (!tab || !(await ensureInjected(tab.id))) return { error: "Can't record on this page (try a normal website)." };
  rec = { on: true, tabId: tab.id, events: [], last: Date.now() };
  browser.tabs.sendMessage(tab.id, { action: "setRecording", on: true }).catch(() => {});
  badge("REC", "#d33");
  return { ok: true };
}

async function stopRecord() {
  if (!rec.on) return { script: "" };
  rec.on = false;
  browser.tabs.sendMessage(rec.tabId, { action: "setRecording", on: false }).catch(() => {});
  badge("");
  const script = toScript(rec.events);
  await browser.storage.local.set({ draft: script }); // popup picks this up if stopped via shortcut
  return { script };
}

async function toTab(msg) {
  const tab = await activeTab();
  if (!tab || !(await ensureInjected(tab.id))) return { error: "Can't run on this page." };
  try { return await browser.tabs.sendMessage(tab.id, msg, { frameId: 0 }); } catch { return { error: "Page not reachable." }; }
}

async function playOrStop(msg) {
  const tab = await activeTab();
  if (!tab || !(await ensureInjected(tab.id))) return { error: "Can't run on this page." };
  browser.tabs.sendMessage(tab.id, msg).catch(() => {}); // all frames, so the focused frame gets keys
  badge(msg.action === "stop" ? "" : "ON", "#2a9d4b");
  return { ok: true };
}

browser.runtime.onMessage.addListener((msg, sender) => {
  switch (msg.action) {
    // from content scripts
    case "key":
      if (rec.on && sender.tab && sender.tab.id === rec.tabId) {
        const now = Date.now();
        rec.events.push({ type: msg.type, key: msg.key, gap: now - rec.last });
        rec.last = now;
      }
      return;
    case "recState":
      return Promise.resolve({ on: rec.on && sender.tab && sender.tab.id === rec.tabId });
    // from popup
    case "startRecord": return startRecord();
    case "stopRecord": return stopRecord();
    case "status": return toTab({ action: "status" }).then((r) => ({ running: !!(r && r.running), recording: rec.on }));
    case "play": return playOrStop({ action: "play", script: msg.script });
    case "stop": return playOrStop({ action: "stop" });
  }
});

browser.commands.onCommand.addListener(async (cmd) => {
  if (cmd === "toggle-record") {
    if (rec.on) await stopRecord(); else await startRecord();
    return;
  }
  if (cmd !== "toggle-loop") return;
  const st = await toTab({ action: "status" });
  if (st && st.running) return playOrStop({ action: "stop" });
  const { macros = {}, selected } = await browser.storage.local.get(["macros", "selected"]);
  playOrStop({ action: "play", script: macros[selected] || "" });
});
