const $ = (id) => document.getElementById(id);
let macros = {}, selected = "";

async function send(msg) { try { return await browser.runtime.sendMessage(msg); } catch { return null; } }
function err(text) { $("err").textContent = text || ""; }

function render() {
  $("list").innerHTML = "";
  for (const n of Object.keys(macros)) $("list").add(new Option(n, n, false, n === selected));
  $("list").add(new Option("+ New macro", ""));
  if (!selected) $("list").value = "";
  $("name").value = selected;
  $("script").value = macros[selected] || "";
}

async function persist() { await browser.storage.local.set({ macros, selected }); }

$("list").onchange = async () => { selected = $("list").value; render(); await persist(); };

$("save").onclick = async () => {
  const name = $("name").value.trim() || "Macro " + (Object.keys(macros).length + 1);
  if (selected && selected !== name) delete macros[selected];
  macros[name] = $("script").value; selected = name;
  await persist(); render();
};

$("del").onclick = async () => { delete macros[selected]; selected = Object.keys(macros)[0] || ""; await persist(); render(); };

function setRec(on) { $("rec").classList.toggle("on", on); $("rec").textContent = on ? "■ Stop recording" : "● Record"; }

$("rec").onclick = async () => {
  err("");
  if (!$("rec").classList.contains("on")) {
    const res = await send({ action: "startRecord" });
    if (!res || res.error) return err((res && res.error) || "Couldn't start recording.");
    window.close(); // hand focus back to the page; reopen popup (or the record shortcut) to stop
  } else {
    const res = await send({ action: "stopRecord" });
    setRec(false);
    await browser.storage.local.remove("draft");
    if (res && res.script) $("script").value = res.script;
    else err("No keys were captured. Click inside the page before typing.");
  }
};

$("loop").onchange = async () => {
  err("");
  const res = await send($("loop").checked ? { action: "play", script: $("script").value } : { action: "stop" });
  if (!res || res.error) { $("loop").checked = false; err((res && res.error) || "Couldn't reach the page."); }
};

// Show the shortcuts actually assigned (user may have changed them in about:addons)
browser.commands.getAll().then((cmds) => {
  const k = (n) => (cmds.find((c) => c.name === n) || {}).shortcut || "not set";
  $("keys").textContent = `Loop on/off: ${k("toggle-loop")} · Record: ${k("toggle-record")}`;
}).catch(() => {});

(async () => {
  ({ macros = {}, selected = "" } = await browser.storage.local.get(["macros", "selected"]));
  if (!Object.keys(macros).length) { macros = { "W + Space + Shift": "hold w\npress Space\nwait 2000\npress Shift" }; selected = "W + Space + Shift"; await persist(); }
  render();
  const { draft } = await browser.storage.local.get("draft");
  if (draft) { $("script").value = draft; await browser.storage.local.remove("draft"); err("Recorded keys loaded. Name it and Save."); }
  const st = await send({ action: "status" });
  if (st) { $("loop").checked = st.running; setRec(st.recording); }
})();
