let originalTitle = '';
let originalIconHref = '';

// Master switch (popup toggle). While false, no rule is applied and the tab keeps its own
// title and icon. Read before the first rule check, then kept in sync via storage.onChanged.
let extensionEnabled = true;

// Capture original title and icon as fallback
function captureOriginalState() {
  if (!originalTitle && document.title) {
    originalTitle = document.title;
  }
  if (!originalIconHref) {
    const links = document.querySelectorAll("link[rel*='icon']:not([data-tab-master])");
    if (links.length > 0) {
      originalIconHref = links[0].href;
    }
  }
}

// Attempt capture immediately and on DOMContentLoaded
captureOriginalState();
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', captureOriginalState);
} else {
  captureOriginalState();
}

// Stop enforcing the title and icon of the rule that was applied last.
function stopObservers() {
  if (window.__tabCustomizerTitleObserver) {
    window.__tabCustomizerTitleObserver.disconnect();
    window.__tabCustomizerTitleObserver = null;
  }
  if (window.__tabCustomizerIconObserver) {
    window.__tabCustomizerIconObserver.disconnect();
    window.__tabCustomizerIconObserver = null;
  }
}

function restoreIcon() {
  const own = document.querySelectorAll("link[rel*='icon']:not([data-tab-master])");
  const added = document.querySelector('link[data-tab-master]');
  if (added) {
    // A page without an icon link of its own got one from us. The browser may keep showing
    // our icon when that link just disappears, so point it at the site's default icon.
    if (own.length) added.remove();
    else added.href = '/favicon.ico';
  }
  if (originalIconHref) {
    own.forEach(link => {
      if (link.href !== originalIconHref) {
        link.href = originalIconHref;
      }
    });
  }
}

function resetToOriginal() {
  stopObservers();
  
  // Restore title
  if (originalTitle && document.title !== originalTitle) {
    document.title = originalTitle;
  }
  
  restoreIcon();
}

function applyRule(rule) {
  const newTitle = rule.actionTitle;
  const iconType = rule.actionIconType;
  const iconValue = rule.actionIconValue;
  
  // The observers of an earlier rule would put its title and icon back.
  stopObservers();
  
  // 1. Title Override
  if (newTitle && newTitle.trim() !== '') {
    const applyTitle = (mutationsList) => {
      // Capture original title before overwriting if browser parses native title
      if (mutationsList) {
        for (const mutation of mutationsList) {
          if (document.title !== newTitle && document.title !== '') {
            originalTitle = document.title;
          }
        }
      }
      if (document.title !== newTitle) {
        document.title = newTitle;
      }
    };
    
    applyTitle();

    if (!window.__tabCustomizerTitleObserver) {
      window.__tabCustomizerTitleObserver = new MutationObserver(applyTitle);
      window.__tabCustomizerTitleObserver.observe(document.documentElement, { 
        childList: true, 
        subtree: true, 
        characterData: true 
      });
    }
  } else {
    if (window.__tabCustomizerTitleObserver) {
      window.__tabCustomizerTitleObserver.disconnect();
      window.__tabCustomizerTitleObserver = null;
    }
    if (originalTitle && document.title !== originalTitle) {
      document.title = originalTitle;
    }
  }

  // 2. Icon Override
  if (iconValue && iconValue.trim() !== '') {
    let iconUrl = '';
    if (iconType === 'emoji') {
       const emojiSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y=".9em" font-size="90">${iconValue}</text></svg>`;
       iconUrl = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(emojiSvg)))}`;
    } else if (iconType === 'image') {
       iconUrl = iconValue;
    } else if (iconType === 'icon') {
       iconUrl = TabMasterIcons.dataUrl(iconValue, rule.actionIconColor);
    }

    if (iconUrl) {
      const applyIcon = () => {
        let links = document.querySelectorAll("link[rel*='icon']");
        let hasOurIcon = false;
        
        links.forEach(link => {
          if (link.href !== iconUrl) {
            // Capture original favicon before overwriting
            if (!originalIconHref && !link.dataset.tabMaster) {
              originalIconHref = link.href;
            }
            link.href = iconUrl;
          } else {
            hasOurIcon = true;
          }
        });

        if (!hasOurIcon && links.length === 0) {
          const link = document.createElement('link');
          link.rel = 'shortcut icon';
          link.dataset.tabMaster = 'added';
          link.href = iconUrl;
          if (document.head) {
             document.head.appendChild(link);
          } else {
             document.documentElement.appendChild(link);
          }
        }
      };

      applyIcon();

      if (!window.__tabCustomizerIconObserver) {
        window.__tabCustomizerIconObserver = new MutationObserver(applyIcon);
        window.__tabCustomizerIconObserver.observe(document.documentElement, { 
          childList: true, 
          subtree: true 
        });
      }
    }
  } else {
    restoreIcon();
  }
}


// After the extension is reloaded or updated, this content script is orphaned: chrome.runtime
// is gone and every extension call throws. Detect that and stop quietly.
function contextAlive() {
  try {
    return !!(chrome && chrome.runtime && chrome.runtime.id);
  } catch (e) {
    return false;
  }
}

function shutDownOrphan() {
  if (urlObserver) urlObserver.disconnect();
  stopObservers();
}

// Which rule applies to this page: temporary rules of this tab and saved rules compete, the most
// specific address wins (see lib/rules.js). Calls back with { rule, temporary } or null.
function findAppliedRule(callback) {
  if (!contextAlive()) {
    shutDownOrphan();
    return;
  }
  try {
    chrome.runtime.sendMessage({ type: 'GET_TAB_RULE' }, (response) => {
      const tempRules = chrome.runtime.lastError || !response ? [] : response.rules || [];
      chrome.storage.local.get(['rules'], (result) => {
        callback(TabMasterRules.pickRule(tempRules, result.rules || [], window.location.href));
      });
    });
  } catch (e) {
    shutDownOrphan();
  }
}

function checkRules() {
  if (!extensionEnabled) {
    resetToOriginal();
    return;
  }
  findAppliedRule((applied) => {
    if (applied) applyRule(applied.rule);
    else resetToOriginal();
  });
}

// Observe dynamic SPA transitions
if (contextAlive()) {
  chrome.storage.local.get(['extensionEnabled'], (stored) => {
    extensionEnabled = stored.extensionEnabled !== false;
    checkRules();
  });
}
let lastUrl = location.href;
const urlObserver = new MutationObserver(() => {
  if (!contextAlive()) {
    shutDownOrphan();
    return;
  }
  const url = location.href;
  if (url !== lastUrl) {
    lastUrl = url;
    checkRules();
  }
});
urlObserver.observe(document.documentElement, { subtree: true, childList: true });

// Listen for updates from the popup, the dashboard or sync
chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace !== 'local') return;
  if (changes.extensionEnabled) extensionEnabled = changes.extensionEnabled.newValue !== false;
  if (changes.rules || changes.tempTabRules || changes.extensionEnabled) {
    checkRules();
  }
});
