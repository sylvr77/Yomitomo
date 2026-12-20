if (!window.hasOwnProperty("yomitomoListenerAdded")) {
  window.yomitomoListenerAdded = true;
  // Track if overlay is initialized and its state
  window.yomitomoOverlayInitialized = false;
  window.yomitomoOverlayVisible = false;

  // Listen for messages from the overlay component via window.postMessage
  window.addEventListener("message", function(event) {
    // Only accept messages from the same window
    if (event.source !== window) return;

    const data = event.data;

    // Handle API requests from the overlay
    if (data?.source === 'yomitomo-overlay' && data.action === 'apiRequest') {
      const reply = response => window.postMessage({
        source: 'yomitomo-content',
        action: 'apiResponse',
        requestId: data.requestId,
        success: response?.success === true,
        data: response?.data,
        error: response?.error || 'Extension disconnected. Refresh this page.',
      }, '*');
      try {
        chrome.runtime.sendMessage({ action: 'apiRequest', data: data.data }).then(reply, () => reply());
      } catch {
        reply();
      }
    }

    if (event.data === "closeOverlayFromInside" && window.yomitomoOverlayInitialized) {
      // Update the state tracking
      window.yomitomoOverlayVisible = false;
      // Send the toggle message back to the overlay to ensure animation
      window.postMessage("toggleOverlay2", "*");
      console.log("Overlay close request processed by content script");
    }
    
  });

  // Listen for messages from the background script
  chrome.runtime.onMessage.addListener((msg) => {
    console.log("Received message in content script:", msg);

    // Check if the message is to toggle the overlay
    if (msg.action === "toggleOverlay2") {
      if (window.yomitomoOverlayInitialized) {
        // Toggle state and send message to the overlay
        window.yomitomoOverlayVisible = !window.yomitomoOverlayVisible;
        window.postMessage("toggleOverlay2", "*");
        console.log("Toggled overlay state to:", window.yomitomoOverlayVisible);
      } else {
        // Initialize the overlay for the first time
        window.yomitomoOverlayInitialized = true;
        window.yomitomoOverlayVisible = true;
        
        // Create the script element to load the overlay
        const script = document.createElement("script");
        script.src = chrome.runtime.getURL("overlay.bundle.js");
        script.type = "module";
        document.body.appendChild(script);
        console.log("Initialized overlay");
      }
    }
  });

  console.log("Content script loaded and listener added.");
}

// Listen for text selection (highlighting)
document.addEventListener("mouseup", function () {
  const selectedText = window.getSelection()?.toString().trim() || "";

  if (selectedText.length > 0) {
    window.postMessage({ action: "highlightedText", highlightedText: selectedText }, "*");
  }
});
