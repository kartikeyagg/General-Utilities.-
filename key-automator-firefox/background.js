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

function toScript(evts) {
  const out = [];
  for (let i = 0; i < evts.length; i++) {
    const e = evts[i], next = evts[i + 1];
    if (e.gap > 40 && out.length) out.push("wait " + e.gap);
    // Collapse a quick down+up of the same key into "press"
    if (e.type === "keydown" && next && next.type === "keyup" && next.key === e.key && next.gap < 250) {
      out.push("press " + e.key); i++;
    } else out.push((e.type === "keydown" ? "down " : "up ") + e.key);
  }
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
