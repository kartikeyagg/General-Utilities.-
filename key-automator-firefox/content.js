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
  //   hold w        -> keep w pressed for the whole loop (in the background)
  //   hold Shift 3s -> press Shift for 3 seconds in the background, then release
  //   press Space   -> tap a key
  //   wait 2s       -> pause (2000 / 2000ms / 2s)
  // Holds never block: the next line runs immediately, so held keys combine
  // with whatever comes next (hold Shift 1s + press a = Shift+A).
  function parse(script) {
    return script.split(/\n|;/).map((l) => l.replace(/\s#.*$/, "").trim()).filter((l) => l && !l.startsWith("#"))
      .map((l) => { const [cmd, ...rest] = l.split(/\s+/); return { cmd: cmd.toLowerCase(), arg: rest.join(" ") }; });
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

  // Background holds: key -> { timer, end }. Auto-repeats keydown like a real held key.
  const holds = {};
  function startHold(name, dur) {
    const end = dur === null ? Infinity : Date.now() + dur;
    const h = holds[name];
    if (h && h.end >= end) return;           // already held at least that long
    if (!h) {
      fire("keydown", name);
      holds[name] = { end, timer: setInterval(() => fire("keydown", name, true), 50) }; // auto-repeat
    }
    const cur = holds[name];
    cur.end = end;
    clearTimeout(cur.release);
    if (end !== Infinity) cur.release = setTimeout(() => releaseHold(name), end - Date.now()); // exact release time
  }
  function releaseHold(name) {
    const h = holds[name];
    if (!h) return;
    clearInterval(h.timer); clearTimeout(h.release); delete holds[name]; fire("keyup", name);
  }

  let gen = 0; // each run gets an id so an old loop can't keep going after a restart
  async function run(script) {
    const steps = parse(script);
    if (!steps.length) return;
    const my = ++gen;
    running = true;
    const isLoopHold = (s) => s.cmd === "hold" && holdArgs(s.arg).dur === null;
    steps.filter(isLoopHold).forEach((s) => startHold(s.arg, null));
    const body = steps.filter((s) => !isLoopHold(s));
    const alive = () => running && gen === my;
    while (alive()) {
      if (!body.length) { await sleep(100); continue; }
      // No delay between lines or between the last line and the first.
      let tookTime = false;
      for (const s of body) {
        if (!alive()) break;
        if (s.cmd === "press") { fire("keydown", s.arg); await sleep(30); fire("keyup", s.arg); tookTime = true; }
        else if (s.cmd === "wait") { const t = ms(s.arg) || 0; if (t > 0) { await sleep(t); tookTime = true; } }
        else if (s.cmd === "hold") { const h = holdArgs(s.arg); startHold(h.key, h.dur); }
      }
      // A round with only holds takes zero time: idle briefly so the page doesn't freeze.
      if (!tookTime) await sleep(50);
    }
  }
  function stop() {
    running = false; gen++;
    Object.keys(holds).forEach(releaseHold);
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
