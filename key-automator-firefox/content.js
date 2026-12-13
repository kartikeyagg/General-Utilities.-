// Runs in the page: records real key presses and replays macros as synthetic key events.
(() => {
  if (window.__keyAutomator) return;
  window.__keyAutomator = true;

  const NAMED = {
    space: [" ", "Space", 32], shift: ["Shift", "ShiftLeft", 16], ctrl: ["Control", "ControlLeft", 17],
    control: ["Control", "ControlLeft", 17], alt: ["Alt", "AltLeft", 18], enter: ["Enter", "Enter", 13],
    tab: ["Tab", "Tab", 9], escape: ["Escape", "Escape", 27], esc: ["Escape", "Escape", 27],
    backspace: ["Backspace", "Backspace", 8], up: ["ArrowUp", "ArrowUp", 38], down: ["ArrowDown", "ArrowDown", 40],
    left: ["ArrowLeft", "ArrowLeft", 37], right: ["ArrowRight", "ArrowRight", 39],
    arrowup: ["ArrowUp", "ArrowUp", 38], arrowdown: ["ArrowDown", "ArrowDown", 40],
    arrowleft: ["ArrowLeft", "ArrowLeft", 37], arrowright: ["ArrowRight", "ArrowRight", 39]
  };
  const held = new Set();   // modifiers currently down
  const holdTimers = {};    // keys held for the whole loop (auto-repeat)
  let running = false;

  function keyInfo(name) {
    const n = NAMED[name.toLowerCase()];
    if (n) return { key: n[0], code: n[1], keyCode: n[2] };
    if (name.length === 1) {
      const up = name.toUpperCase();
      const code = /[a-z]/i.test(name) ? "Key" + up : /\d/.test(name) ? "Digit" + name : "";
      return { key: name.toLowerCase(), code, keyCode: up.charCodeAt(0) };
    }
    return { key: name, code: name, keyCode: 0 };
  }

  function fire(type, name, repeat = false) {
    const k = keyInfo(name);
    if (type === "keydown" && ["Shift", "Control", "Alt"].includes(k.key)) held.add(k.key);
    if (type === "keyup") held.delete(k.key);
    const ev = new KeyboardEvent(type, {
      key: k.key, code: k.code, keyCode: k.keyCode, which: k.keyCode, repeat,
      shiftKey: held.has("Shift"), ctrlKey: held.has("Control"), altKey: held.has("Alt"),
      bubbles: true, cancelable: true, composed: true
    });
    (document.activeElement || document.body || document).dispatchEvent(ev);
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // Script format, one command per line:
  //   hold w      -> keep w pressed for the whole loop
  //   hold Shift 3s -> hold Shift for 3 seconds, then release (also 3000 / 3000ms / 1.5s)
  //   press Space -> tap a key
  //   down Shift / up Shift
  //   wait 2000   -> milliseconds (also 2s)
  function parse(script) {
    return script.split(/\n|;/).map((l) => l.replace(/\s#.*$/, "").trim()).filter((l) => l && !l.startsWith("#"))
      .map((l) => { const [cmd, ...rest] = l.split(/\s+/); return { cmd: cmd.toLowerCase(), arg: rest.join(" ") }; });
  }

  function startHold(name) {
    if (holdTimers[name]) return;
    fire("keydown", name);
    holdTimers[name] = setInterval(() => fire("keydown", name, true), 50);
  }
  function stopHolds() {
    for (const name in holdTimers) { clearInterval(holdTimers[name]); fire("keyup", name); delete holdTimers[name]; }
  }

  // "3000" / "3000ms" -> 3000, "1.5s" -> 1500, anything else -> null
  function ms(t) {
    const m = /^(\d+(?:\.\d+)?)(ms|s)?$/i.exec(t || "");
    return m ? Math.round(parseFloat(m[1]) * (m[2] && m[2].toLowerCase() === "s" ? 1000 : 1)) : null;
  }
  // "hold Shift 3s" -> { key: "Shift", dur: 3000 }; "hold w" -> { key: "w", dur: null }
  function holdArgs(arg) {
    const parts = arg.split(/\s+/), dur = parts.length > 1 ? ms(parts[parts.length - 1]) : null;
    return { key: dur === null ? arg : parts.slice(0, -1).join(" "), dur };
  }
  async function timedHold(name, dur) {
    fire("keydown", name);
    const end = Date.now() + dur;
    while (running && Date.now() < end) { await sleep(Math.min(50, end - Date.now())); if (running && Date.now() < end) fire("keydown", name, true); }
    fire("keyup", name);
  }

  async function run(script) {
    const steps = parse(script);
    if (!steps.length) return;
    running = true;
    const isTimed = (s) => s.cmd === "hold" && holdArgs(s.arg).dur !== null;
    steps.filter((s) => s.cmd === "hold" && !isTimed(s)).forEach((s) => startHold(s.arg));
    const body = steps.filter((s) => s.cmd !== "hold" || isTimed(s));
    while (running) {
      if (!body.length) { await sleep(100); continue; }
      for (const s of body) {
        if (!running) break;
        if (s.cmd === "press") { fire("keydown", s.arg); await sleep(30); fire("keyup", s.arg); }
        else if (s.cmd === "down") fire("keydown", s.arg);
        else if (s.cmd === "up") fire("keyup", s.arg);
        else if (s.cmd === "wait") await sleep(ms(s.arg) || 0);
        else if (s.cmd === "hold") { const h = holdArgs(s.arg); await timedHold(h.key, h.dur); }
        await sleep(10);
      }
    }
  }
  function stop() {
    running = false;
    stopHolds();
    [...held].forEach((k) => fire("keyup", k));
  }

  // ---- Recording: forward real (trusted) key presses to the background ----
  let recording = false;
  const nameOf = (e) => (e.key === " " ? "Space" : e.key);
  function onRec(e) {
    if (!recording || !e.isTrusted || e.repeat) return;
    browser.runtime.sendMessage({ action: "key", type: e.type, key: nameOf(e) }).catch(() => {});
  }
  window.addEventListener("keydown", onRec, true);
  window.addEventListener("keyup", onRec, true);
  // Frames that load mid-recording (or after a reload) join in.
  browser.runtime.sendMessage({ action: "recState" }).then((r) => { recording = !!(r && r.on); }).catch(() => {});

  browser.runtime.onMessage.addListener((msg) => {
    switch (msg.action) {
      case "ping": return Promise.resolve(true);
      case "setRecording": recording = msg.on; return;
      case "play": stop(); run(msg.script); return Promise.resolve({ running: true });
      case "stop": stop(); return Promise.resolve({ running: false });
      case "status": return Promise.resolve({ running });
    }
  });
})();
