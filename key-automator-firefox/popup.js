const $ = (id) => document.getElementById(id);
let macros = {}, selected = "";

async function tab() { return (await browser.tabs.query({ active: true, currentWindow: true }))[0]; }
async function send(msg) { try { return await browser.tabs.sendMessage((await tab()).id, msg); } catch { return null; } }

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

$("rec").onclick = async () => {
  if ($("rec").classList.toggle("on")) {
    $("rec").textContent = "■ Stop recording";
    await send({ action: "record" });
    window.close(); // hand focus back to the page so keys are captured; reopen popup to stop
  } else {
    $("rec").textContent = "● Record";
    const res = await send({ action: "stopRecord" });
    if (res) $("script").value = res.script;
  }
};

$("loop").onchange = async () => {
  await send($("loop").checked ? { action: "play", script: $("script").value } : { action: "stop" });
};

(async () => {
  ({ macros = {}, selected = "" } = await browser.storage.local.get(["macros", "selected"]));
  if (!Object.keys(macros).length) { macros = { "W + Space + Shift": "hold w\npress Space\nwait 2000\npress Shift" }; selected = "W + Space + Shift"; await persist(); }
  render();
  const st = await send({ action: "status" });
  if (st) {
    $("loop").checked = st.running;
    if (st.recording) { $("rec").classList.add("on"); $("rec").textContent = "■ Stop recording"; }
  }
})();
