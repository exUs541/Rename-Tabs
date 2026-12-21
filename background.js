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

  if (message.type === 'SET_TEMP_RULE') {
    const tabId = sender.tab ? sender.tab.id : message.tabId;
    if (!tabId || !message.rule) {
      sendResponse({ success: false });
      return false;
    }
    // A rule for the same address replaces the earlier one, all others stay.
    writeTempRules(tabId, (rules) => {
      const key = TabMasterRules.scopeKey(message.rule);
      return [...rules.filter((r) => TabMasterRules.scopeKey(r) !== key), message.rule];
    }).then(() => sendResponse({ success: true }));
    return true; // Keep channel open for async
  }

  // Removes the temporary rules with the given keys, or every temporary rule of the tab without any.
  if (message.type === 'CLEAR_TEMP_RULE') {
    const tabId = sender.tab ? sender.tab.id : message.tabId;
    if (!tabId) {
      sendResponse({ success: false });
      return false;
    }
    writeTempRules(tabId, (rules) => (
      message.keys ? rules.filter((r) => !message.keys.includes(TabMasterRules.scopeKey(r))) : []
    )).then(() => sendResponse({ success: true }));
    return true; // Keep channel open for async
  }

  if (message.type === 'GET_SHORTCUT') {
    chrome.commands.getAll((commands) => {
      const command = (commands || []).find((c) => c.name === CUSTOMIZER_COMMAND);
      sendResponse({ shortcut: command && command.shortcut ? command.shortcut : '' });
    });
    return true; // Keep channel open for async
  }

  if (message.type === 'OPEN_SHORTCUT_SETTINGS') {
    openShortcutSettings();
    sendResponse({ success: true });
    return false;
  }
});

const CUSTOMIZER_COMMAND = 'open-customizer';

async function readTempRules(tabId) {
  const { tempTabRules } = await chrome.storage.local.get(['tempTabRules']);
  return TabMasterRules.tempRulesOf((tempTabRules || {})[tabId]);
}

// Applies `change` to the temporary rules of a tab, saves them and tells the tab to look again.
async function writeTempRules(tabId, change) {
  const { tempTabRules } = await chrome.storage.local.get(['tempTabRules']);
  const all = tempTabRules || {};
  const next = change(TabMasterRules.tempRulesOf(all[tabId]));
  if (next.length) all[tabId] = next;
  else delete all[tabId];
  await chrome.storage.local.set({ tempTabRules: all });
  chrome.tabs.sendMessage(tabId, { type: 'REFRESH_RULES' }, () => {
    // The tab may be closed or have no content script (for example a browser page).
    void chrome.runtime.lastError;
  });
}

// The browser's own page where extension shortcuts are assigned. Extensions cannot set them directly.
function openShortcutSettings() {
  const scheme = /\bEdg\//.test(navigator.userAgent) ? 'edge' : 'chrome';
  chrome.tabs.create({ url: scheme + '://extensions/shortcuts' });
}

// Keyboard shortcut: open the customize window on the current tab.
chrome.commands.onCommand.addListener(async (command, activeTab) => {
  if (command !== CUSTOMIZER_COMMAND) return;
  if (!(await readEnabled())) return;
  const tab = activeTab || (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0];
  if (!tab || !tab.id) return;
  chrome.tabs.sendMessage(tab.id, {
    type: 'OPEN_CUSTOMIZER_MODAL',
    tabId: tab.id,
    url: tab.url,
    title: tab.title
  }, () => {
    // Browser pages and the web store do not run content scripts.
    void chrome.runtime.lastError;
  });
});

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

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "customize-tab" || info.menuItemId === "customize-tab-page") {
    chrome.tabs.sendMessage(tab.id, {
      type: "OPEN_CUSTOMIZER_MODAL",
      tabId: tab.id,
      url: tab.url,
      title: tab.title
    }, (response) => {
      if (chrome.runtime.lastError) {
        console.warn("Could not open customizer modal (expected on non-content script tabs):", chrome.runtime.lastError.message);
      }
    });
  }
});
