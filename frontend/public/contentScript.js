// Import in Chrome's isolated content-script world. The page never handles extension messages.
let overlay;
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message.action !== 'toggleOverlay2') return;
  if (overlay) {
    window.dispatchEvent(new Event('yomitomo-toggle'));
  } else {
    overlay = import(chrome.runtime.getURL('overlay.bundle.js')).catch(error => {
      overlay = undefined;
      console.error('Could not load Yomitomo', error);
    });
  }
  respond({ received: true });
});
