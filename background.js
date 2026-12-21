importScripts('lib/rules.js');

chrome.storage.onChanged.addListener(async (changes, namespace) => {
  // Ignore changes if they don't involve rules
  if (!changes.rules) return;

  if (namespace === 'local') {
    const localCheck = await chrome.storage.local.get(['syncEnabled']);
    if (!localCheck.syncEnabled) return;

    const newLocalRules = changes.rules.newValue || [];
    const syncableRules = newLocalRules.filter(r => r.actionIconType !== 'image');

    // Retrieve current sync to compare
    const syncData = await chrome.storage.sync.get(['rules']);
    const currentSyncRules = syncData.rules || [];

    // Push to sync only if there's a difference
    if (JSON.stringify(syncableRules) !== JSON.stringify(currentSyncRules)) {
      try {
        await chrome.storage.sync.set({ rules: syncableRules });
      } catch (err) {
        console.error("TabMaster Sync Error:", err);
      }
    }
  }

  if (namespace === 'sync') {
    // Only pull from sync if sync is enabled locally
    const localCheck = await chrome.storage.local.get(['syncEnabled']);
    if (!localCheck.syncEnabled) return;

    const newSyncRules = changes.rules.newValue || [];
    
    // Retrieve current local to compare and merge
    const localData = await chrome.storage.local.get(['rules']);
    const localRules = localData.rules || [];

    // Local 'image' rules are preserved
    const imageRules = localRules.filter(r => r.actionIconType === 'image');
    
    // Merge by mapping
    const mergedMap = new Map();
    for (const rule of newSyncRules) mergedMap.set(rule.id, rule);
    for (const rule of imageRules) mergedMap.set(rule.id, rule); // Image rules override if collision

    const mergedRules = Array.from(mergedMap.values());

    // Write to local only if there's a difference
    // Note: sorting or order might fluctuate. For strict stability, keep order logic if needed.
    // For now, JSON stringify comparing the values will work if order is preserved by Array.from(Map).
    // Let's just write to local if the map sizes or contents slightly differ, or just trust the JSON check.
    // Best way to compare deep equivalence of arrays when order doesn't explicitly matter is checking length and fields, 
    // but JSON stringify usually handles the map iteration order well enough since sync rules come first.
    if (JSON.stringify(mergedRules) !== JSON.stringify(localRules)) {
      await chrome.storage.local.set({ rules: mergedRules });
    }
  }
});

// Listener for manual push triggers from UI and tab customization options
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'FORCE_SYNC_PUSH') {
    (async () => {
      try {
        const { rules } = await chrome.storage.local.get(['rules']);
        const syncableRules = (rules || []).filter(r => r.actionIconType !== 'image');
        await chrome.storage.sync.set({ rules: syncableRules });
        sendResponse({ success: true });
      } catch (e) {
        sendResponse({ success: false, error: e.message });
      }
    })();
    return true; // Keep message channel open for async
  }

  // Temporary rules are kept per tab id as a list; see lib/rules.js for their shape.
  if (message.type === 'GET_TAB_RULE') {
    const tabId = sender.tab ? sender.tab.id : null;
    if (!tabId) {
      sendResponse({ rules: [] });
      return false;
    }
    readTempRules(tabId).then((rules) => sendResponse({ rules }));
    return true; // Keep channel open for async
  }
});

async function readTempRules(tabId) {
  const { tempTabRules } = await chrome.storage.local.get(['tempTabRules']);
  return TabMasterRules.tempRulesOf((tempTabRules || {})[tabId]);
}

// Clean up temporary rules when tabs are closed
chrome.tabs.onRemoved.addListener((tabId) => {
  chrome.storage.local.get(['tempTabRules'], (result) => {
    const tempTabRules = result.tempTabRules || {};
    if (tempTabRules[tabId]) {
      delete tempTabRules[tabId];
      chrome.storage.local.set({ tempTabRules });
    }
  });
});

// Setup tab and page right-click context menus
function createMenus() {
  chrome.contextMenus.removeAll(() => {
    // 1. Page context menu (always supported on all versions)
    chrome.contextMenus.create({
      id: "customize-tab-page",
      title: "Rename tab / change icon...",
      contexts: ["page"]
    });

    // 2. Tab context menu (supported in newer browser versions)
    try {
      chrome.contextMenus.create({
        id: "customize-tab",
        title: "Rename tab / change icon...",
        contexts: ["tab"]
      }, () => {
        if (chrome.runtime.lastError) {
          console.log("Tab context menu registration error (ignoring):", chrome.runtime.lastError.message);
        }
      });
    } catch (e) {
      console.log("Tab context menu not supported by this browser version (ignoring):", e.message);
    }
  });
}

// ── Master switch ─────────────────────────────────────────────────────────────
// `extensionEnabled` (chrome.storage.local, on by default) is flipped from the popup.
// While it is off the right-click entries are removed and the toolbar badge shows OFF;
// content.js puts every tab's original title and icon back.
function applyEnabledState(enabled) {
  chrome.action.setBadgeText({ text: enabled ? '' : 'OFF' });
  if (!enabled) chrome.action.setBadgeBackgroundColor({ color: '#6b7280' });
  if (enabled) createMenus();
  else chrome.contextMenus.removeAll();
}

async function readEnabled() {
  const { extensionEnabled } = await chrome.storage.local.get('extensionEnabled');
  return extensionEnabled !== false;
}

chrome.runtime.onInstalled.addListener(async () => applyEnabledState(await readEnabled()));
chrome.runtime.onStartup.addListener(async () => applyEnabledState(await readEnabled()));
chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace === 'local' && changes.extensionEnabled) {
    applyEnabledState(changes.extensionEnabled.newValue !== false);
  }
});

// The rule window is the toolbar popup. The right-click entries and the "set-rule" keyboard
// shortcut open it for the tab they were used on.
async function openRulePopup(tab) {
  if (!tab || !tab.id) return;
  try {
    // The popup always belongs to the selected tab, so select the clicked one first.
    await chrome.tabs.update(tab.id, { active: true });
    await chrome.action.openPopup({ windowId: tab.windowId });
  } catch (e) {
    // Older browsers cannot open the popup from code: show the same page in a small window.
    chrome.windows.create({
      url: chrome.runtime.getURL('popup/popup.html?tabId=' + tab.id),
      type: 'popup',
      width: 400,
      height: 640
    });
  }
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "customize-tab" || info.menuItemId === "customize-tab-page") openRulePopup(tab);
});

chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command !== 'set-rule') return;
  openRulePopup(tab || (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0]);
});
