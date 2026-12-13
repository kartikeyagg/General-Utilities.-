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
  let running = false, recording = false, recStart = 0, recLast = 0, recEvents = [];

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
  //   press Space -> tap a key
  //   down Shift / up Shift
  //   wait 2000   -> milliseconds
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

  async function run(script) {
    const steps = parse(script);
    if (!steps.length) return;
    running = true;
    steps.filter((s) => s.cmd === "hold").forEach((s) => startHold(s.arg));
    const body = steps.filter((s) => s.cmd !== "hold");
    while (running) {
      if (!body.length) { await sleep(100); continue; }
      for (const s of body) {
        if (!running) break;
        if (s.cmd === "press") { fire("keydown", s.arg); await sleep(30); fire("keyup", s.arg); }
        else if (s.cmd === "down") fire("keydown", s.arg);
        else if (s.cmd === "up") fire("keyup", s.arg);
        else if (s.cmd === "wait") await sleep(parseInt(s.arg, 10) || 0);
        await sleep(10);
      }
    }
  }
  function stop() {
    running = false;
    stopHolds();
    [...held].forEach((k) => fire("keyup", k));
  }

  // ---- Recording (only real, trusted key presses) ----
  const nameOf = (e) => (e.key === " " ? "Space" : e.key);
  function onRec(e) {
    if (!recording || !e.isTrusted || e.repeat) return;
    const now = performance.now();
    recEvents.push({ type: e.type, key: nameOf(e), gap: Math.round(now - recLast) });
    recLast = now;
  }
  window.addEventListener("keydown", onRec, true);
  window.addEventListener("keyup", onRec, true);

  function toScript(evts) {
    const out = [];
    for (let i = 0; i < evts.length; i++) {
      const e = evts[i], next = evts[i + 1];
      if (e.gap > 40 && out.length) out.push("wait " + e.gap);
      // Collapse quick down+up into "press"
      if (e.type === "keydown" && next && next.type === "keyup" && next.key === e.key && next.gap < 250) {
        out.push("press " + e.key); i++;
      } else out.push((e.type === "keydown" ? "down " : "up ") + e.key);
    }
    return out.join("\n");
  }

  browser.runtime.onMessage.addListener((msg) => {
    if (window !== window.top && msg.action !== "play" && msg.action !== "toggle" && msg.action !== "stop") return;
    switch (msg.action) {
      case "record": recording = true; recEvents = []; recStart = recLast = performance.now(); return Promise.resolve({ ok: true });
      case "stopRecord": recording = false; return Promise.resolve({ script: toScript(recEvents) });
      case "play": stop(); run(msg.script); return Promise.resolve({ running: true });
      case "stop": stop(); return Promise.resolve({ running: false });
      case "toggle": if (running) stop(); else run(msg.script); return Promise.resolve({ running });
      case "status": return Promise.resolve({ running, recording });
    }
  });
})();
