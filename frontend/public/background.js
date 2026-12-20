// Native side panels belong to a browser window, including when the active tab changes.
const openWindows = new Set();
chrome.sidePanel.onOpened?.addListener(({ windowId }) => openWindows.add(windowId));
chrome.sidePanel.onClosed?.addListener(({ windowId }) => openWindows.delete(windowId));

chrome.commands.onCommand.addListener((command, tab) => {
  if (command !== 'toggle_overlay' || !tab) return;
  const windowId = tab.windowId;
  if (openWindows.has(windowId) && chrome.sidePanel.close) {
    chrome.sidePanel.close({ windowId });
  } else {
    chrome.sidePanel.open({ windowId });
  }
});
