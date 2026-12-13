// Forwards the keyboard shortcut toggle to the active tab.
browser.commands.onCommand.addListener(async (cmd) => {
  if (cmd !== "toggle-loop") return;
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (!tab) return;
  const { macros = {}, selected } = await browser.storage.local.get(["macros", "selected"]);
  browser.tabs.sendMessage(tab.id, { action: "toggle", script: macros[selected] || "" }).catch(() => {});
});
