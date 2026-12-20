// chrome.action.onClicked.addListener((tab) => {
//   chrome.scripting.executeScript({
//     target: { tabId: tab.id },
//     files: ["overlay.bundle.js"],
//   });
// });

// Listen for keyboard command to toggle overlay
chrome.commands.onCommand.addListener((command) => {
  if (command === "toggle_overlay") {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs.length === 0) {
        console.error("No active tab found.");
        return;
      }

      const tabId = tabs[0].id;
      
      // Send message to content script to toggle overlay
      chrome.tabs.sendMessage(tabId, { action: "toggleOverlay2" }, (response) => {
        if (chrome.runtime.lastError) {
          console.error("Error sending message: ", chrome.runtime.lastError.message);
        } else {
          console.log("Message sent to content script via keyboard shortcut");
        }
      });
    });
  }
});

// Send a message to the content script to toggle the overlay
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "toggleOverlay") {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs.length === 0) {
        console.error("No active tab found.");
        return;
      }

      const tabId = tabs[0].id;

      // Send a message instead of reinjecting content script
      chrome.tabs.sendMessage(tabId, { action: "toggleOverlay2" }, (response) => {
        if (chrome.runtime.lastError) {
          console.error("Error sending message: ", chrome.runtime.lastError.message);
        } else {
          console.log("Message sent to content script");
        }
      });
    });
  }

  if (message.action === "openAnkiEditor") {
    const url = new URL(chrome.runtime.getURL("src/anki/index.html"));
    const source = new URL(sender.tab?.url || 'about:blank');
    url.hash = new URLSearchParams({
      expression: String(message.expression || '').slice(0, 1000),
      source: /^https?:$/.test(source.protocol) ? source.origin + source.pathname : ''
    }).toString();
    chrome.windows.create({ url: url.href, type: 'popup', width: 640, height: 820 })
      .then(() => sendResponse({ success: true }), () => sendResponse({ success: false }));
    return true;
  }

  // Handle API requests
  if (message.action === "apiRequest") {
    fetch("http://127.0.0.1:5000/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(message.data),
      signal: AbortSignal.timeout(25000)
    })
    .then(async response => {
      const data = await response.json().catch(() => null);
      if (!response.ok || typeof data?.message !== "string") {
        sendResponse({ success: false, error: data?.message || "Unexpected response from the Yomitomo server." });
        return;
      }
      sendResponse({ success: true, data });
    })
    .catch(error => {
      sendResponse({ success: false, error: error.name === "TimeoutError"
        ? "Yomitomo timed out. Try a shorter selection."
        : "Cannot reach Yomitomo on port 5000. Start npm run dev in the project folder." });
    });
    return true; // Indicates we will send a response asynchronously
  }

});
