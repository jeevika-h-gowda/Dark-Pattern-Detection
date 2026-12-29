// Receives live results from content.js, shows the count on the icon
// and keeps the latest result per tab for the popup.

chrome.runtime.onMessage.addListener((msg, sender) => {
  const tabId = sender.tab?.id;
  if (tabId === undefined) return;

  if (msg.type === "LIVE_RESULT") {
    chrome.storage.session.set({ ["tab_" + tabId]: msg.result });
    chrome.action.setBadgeText({ tabId, text: String(msg.total) });
    chrome.action.setBadgeBackgroundColor({
      tabId,
      color: msg.total === 0 ? "#6b7280" : "#dc2626"
    });
  }

  if (msg.type === "LIVE_OFF") {
    chrome.storage.session.remove("tab_" + tabId);
    chrome.action.setBadgeText({ tabId, text: "" });
  }
});

chrome.tabs.onRemoved.addListener(tabId => {
  chrome.storage.session.remove("tab_" + tabId);
});