// Runs automatically on the supported sites.
// scanner.js (loaded before this file) provides scanPage() and clearPageHighlights().

(() => {
  let enabled = true;
  let showHighlights = true;
  let timer = null;
  let lastRun = 0;

  function send(message) {
    try {
      chrome.runtime.sendMessage(message).catch(() => {});
    } catch (e) {
      // extension was reloaded; ignore
    }
  }

  function run() {
    lastRun = Date.now();

    if (!enabled) {
      clearPageHighlights();
      send({ type: "LIVE_OFF" });
      return;
    }

    // scanPage(false) clears old marks and does not paint new ones,
    // so turning highlights off never flickers.
    const result = scanPage(showHighlights);

    const total = result.patterns.reduce((s, p) => s + p.count, 0);

    send({ type: "LIVE_RESULT", total, result });
  }

  // Wait for the page to settle, and scan at most once every ~4 seconds
  // so countdown timers do not cause constant re-scanning.
  function schedule() {
    // Throttle, not debounce: if a scan is already waiting, keep that one.
    // (A debounce never fires on pages like Amazon that change constantly.)
    if (timer) return;
    const wait = Math.max(1500, 4000 - (Date.now() - lastRun));
    timer = setTimeout(() => {
      timer = null;
      run();
    }, wait);
  }

  function applySettings(s) {
    enabled = s.liveEnabled !== false;
    showHighlights = s.showHighlights !== false;
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (!changes.liveEnabled && !changes.showHighlights) return;

    if (changes.liveEnabled) enabled = changes.liveEnabled.newValue !== false;
    if (changes.showHighlights)
      showHighlights = changes.showHighlights.newValue !== false;

    run();
  });

  chrome.storage.local
    .get({ liveEnabled: true, showHighlights: true })
    .then(s => {
      applySettings(s);

      if (document.readyState === "complete") schedule();
      else window.addEventListener("load", schedule);

      // Safety net: re-scan every 6 seconds even if no change is noticed.
      setInterval(() => {
        if (enabled && !document.hidden) schedule();
      }, 6000);

      // Watch added/removed nodes AND selection-state changes.
      // Sites like Amazon render add-ons late and flip their
      // checked / "Added" state through attributes or classes, which
      // childList alone never reports.
      // Our own highlight changes only touch "style" and "data-darkscan",
      // which are not in the attributeFilter, so they cannot re-trigger a scan.
      new MutationObserver(() => {
        if (enabled) schedule();
      }).observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: [
          "checked",
          "aria-checked",
          "aria-pressed",
          "aria-selected",
          "data-state",
          "data-checked",
          "data-selected",
          "class"
        ]
      });
    });
})();