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
        callback(TabMasterRules.pickRule(tempRules, result.rules || [], window.location.href), tempRules, result.rules || []);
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

// Listen for updates from options page, background context menu, or sync triggers
chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace !== 'local') return;
  if (changes.extensionEnabled) extensionEnabled = changes.extensionEnabled.newValue !== false;
  if (changes.rules || changes.tempTabRules || changes.extensionEnabled) {
    checkRules();
  }
});

// Receive message triggers from the background (context menu, keyboard shortcut)
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'OPEN_CUSTOMIZER_MODAL') {
    if (!extensionEnabled) {
      sendResponse({ success: false });
      return;
    }
    showCustomizerModal(message.title, message.url);
    sendResponse({ success: true });
  } else if (message.type === 'REFRESH_RULES') {
    checkRules();
    sendResponse({ success: true });
  }
});

// ── Customize window ──────────────────────────────────────────────────────────

function showCustomizerModal(currentTitle, currentUrl) {
  if (!contextAlive()) return;
  findAppliedRule((applied, tempRules, rules) => {
    drawModal({
      applied,
      tempRules,
      rules,
      pageUrl: currentUrl || window.location.href
    });
  });
}

// Where the window starts: the address and duration of the rule that applies to this tab, or a
// rule for the whole tab when nothing applies yet.
function initialScope(applied, pageUrl) {
  const address = TabMasterRules.pageAddress(pageUrl);
  if (!applied) return { duration: 'temporary', mode: 'tab', address };
  const duration = applied.temporary ? 'temporary' : 'permanent';
  if (applied.rule.conditionType === TabMasterRules.TAB) return { duration, mode: 'tab', address };
  const scope = TabMasterRules.toAddressScope(applied.rule);
  // Rules this window cannot express (ends with, does not contain, ...) only lend their title and icon.
  return scope ? { duration, mode: scope.mode, address: scope.address } : { duration, mode: 'below', address };
}

const MODAL_ICONS = {
  keyboard: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/></svg>',
  eye: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  eyeOff: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.9 17.9A10.9 10.9 0 0 1 12 19C5 19 1 12 1 12a18.5 18.5 0 0 1 5.1-5.9M9.9 5.1A10.4 10.4 0 0 1 12 5c7 0 11 7 11 7a18.5 18.5 0 0 1-2.2 3.2M1 1l22 22"/><path d="M14.1 14.1a3 3 0 1 1-4.2-4.2"/></svg>',
  trash: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6"/></svg>'
};

const MODAL_CSS = `
    :host {
      all: initial;
      font-family: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    }

    .overlay {
      position: fixed;
      top: 0;
      left: 0;
      width: 100vw;
      height: 100vh;
      background: rgba(10, 11, 18, 0.6);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      display: flex;
      align-items: center;
      justify-content: center;
      animation: fadeIn 0.25s ease-out forwards;
    }

    .modal {
      background: #1a1d2d;
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 20px;
      width: 90%;
      max-width: 480px;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.5), 0 0 40px rgba(99, 102, 241, 0.1);
      overflow: hidden;
      color: #edf2f7;
      display: flex;
      flex-direction: column;
      animation: slideUp 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards;
    }

    .modal-header {
      padding: 20px 24px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .modal-header h2 {
      font-size: 20px;
      font-weight: 600;
      margin: 0;
      background: linear-gradient(135deg, #6366f1, #d946ef);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
    }

    .btn-close {
      background: transparent;
      border: none;
      color: #a0aec0;
      font-size: 24px;
      cursor: pointer;
      padding: 0;
      line-height: 1;
      transition: color 0.2s, transform 0.2s;
    }

    .btn-close:hover {
      color: #edf2f7;
      transform: rotate(90deg);
    }

    .modal-body {
      padding: 24px;
      max-height: 70vh;
      overflow-y: auto;
    }

    .form-group {
      margin-bottom: 20px;
    }

    .form-group label {
      display: block;
      font-size: 13px;
      font-weight: 500;
      color: #a0aec0;
      margin-bottom: 8px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    input[type="text"] {
      width: 100%;
      box-sizing: border-box;
      background: rgba(0, 0, 0, 0.2);
      border: 1px solid rgba(255, 255, 255, 0.08);
      color: #edf2f7;
      padding: 12px 16px;
      border-radius: 10px;
      font-family: inherit;
      font-size: 15px;
      transition: border-color 0.2s, box-shadow 0.2s;
    }

    input[type="text"]:focus {
      outline: none;
      border-color: #6366f1;
      box-shadow: 0 0 0 2px rgba(99, 102, 241, 0.2);
    }

    .tab-type-selector {
      display: flex;
      gap: 8px;
      background: rgba(0, 0, 0, 0.2);
      padding: 4px;
      border-radius: 10px;
      margin-bottom: 12px;
    }

    .tab-btn {
      flex: 1;
      background: transparent;
      border: none;
      color: #a0aec0;
      padding: 8px;
      border-radius: 8px;
      font-family: inherit;
      font-size: 14px;
      font-weight: 500;
      cursor: pointer;
      transition: all 0.2s;
    }

    .tab-btn.active {
      background: rgba(255, 255, 255, 0.08);
      color: #edf2f7;
    }

    .section-content {
      display: block;
    }

    .section-content.hidden {
      display: none !important;
    }

    .emoji-picker-container {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .quick-emojis {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .quick-emoji {
      font-size: 20px;
      padding: 8px;
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid rgba(255, 255, 255, 0.04);
      border-radius: 8px;
      cursor: pointer;
      transition: all 0.2s;
      user-select: none;
    }

    .quick-emoji:hover {
      background: rgba(255, 255, 255, 0.08);
      transform: scale(1.15);
    }

    .quick-emoji.selected {
      background: rgba(99, 102, 241, 0.15);
      border-color: rgba(99, 102, 241, 0.4);
    }

    .file-picker-container {
      display: flex;
      align-items: center;
      gap: 16px;
    }

    input[type="file"] {
      flex: 1;
      color: #a0aec0;
      font-size: 14px;
    }

    input[type="file"]::file-selector-button {
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.08);
      color: #edf2f7;
      padding: 8px 16px;
      border-radius: 8px;
      cursor: pointer;
      font-family: inherit;
      margin-right: 12px;
      transition: all 0.2s;
    }

    input[type="file"]::file-selector-button:hover {
      background: rgba(255, 255, 255, 0.12);
    }

    .image-preview {
      width: 48px;
      height: 48px;
      border-radius: 8px;
      background: rgba(0, 0, 0, 0.2);
      border: 1px dashed rgba(255, 255, 255, 0.1);
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
    }

    .image-preview img {
      width: 100%;
      height: 100%;
      object-fit: contain;
    }

    .preview-placeholder {
      font-size: 9px;
      color: #a0aec0;
      text-align: center;
    }

    .rule-options {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .radio-label {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      background: rgba(0, 0, 0, 0.15);
      border: 1px solid rgba(255, 255, 255, 0.04);
      padding: 12px;
      border-radius: 10px;
      cursor: pointer;
      transition: all 0.2s;
    }

    .radio-label:hover {
      background: rgba(255, 255, 255, 0.04);
      border-color: rgba(99, 102, 241, 0.2);
    }

    /* ".form-group label" is more specific than ".radio-label", so these rows need their own reset */
    .form-group label.radio-label {
      display: flex;
      margin-bottom: 0;
      text-transform: none;
      letter-spacing: normal;
    }

    .radio-label input[type="radio"] {
      accent-color: #6366f1;
      margin-top: 3px;
      cursor: pointer;
    }

    .radio-custom-content {
      display: flex;
      flex-direction: column;
    }

    .radio-custom-content strong {
      font-size: 14px;
      color: #edf2f7;
    }

    .radio-custom-content span {
      font-size: 12px;
      color: #a0aec0;
      margin-top: 2px;
    }

    .modal-footer {
      padding: 16px 24px;
      border-top: 1px solid rgba(255, 255, 255, 0.08);
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: rgba(0, 0, 0, 0.1);
    }

    .btn {
      font-family: inherit;
      font-size: 14px;
      font-weight: 600;
      padding: 10px 18px;
      border-radius: 8px;
      border: none;
      cursor: pointer;
      transition: all 0.2s;
    }

    .btn-primary {
      background: linear-gradient(135deg, #6366f1, #d946ef);
      color: white;
      box-shadow: 0 4px 15px rgba(99, 102, 241, 0.25);
    }

    .btn-primary:hover {
      transform: translateY(-1px);
      box-shadow: 0 6px 20px rgba(99, 102, 241, 0.35);
    }

    .btn-muted {
      background: transparent;
      color: #a0aec0;
      border: 1px solid rgba(255, 255, 255, 0.08);
    }

    .btn-muted:hover {
      background: rgba(255, 255, 255, 0.04);
      color: #edf2f7;
    }

    .btn-secondary {
      background: rgba(239, 68, 68, 0.1);
      color: #ef4444;
      border: 1px solid rgba(239, 68, 68, 0.2);
    }

    .btn-secondary:hover {
      background: rgba(239, 68, 68, 0.2);
    }

    @keyframes fadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }

    @keyframes slideUp {
      from {
        opacity: 0;
        transform: translateY(20px);
      }
      to {
        opacity: 1;
        transform: translateY(0);
      }
    }
  
    .header-actions {
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .icon-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 30px;
      height: 30px;
      padding: 0;
      background: transparent;
      border: 1px solid transparent;
      border-radius: 8px;
      color: #a0aec0;
      cursor: pointer;
      transition: all 0.2s;
    }

    .icon-btn:hover {
      background: rgba(255, 255, 255, 0.06);
      color: #edf2f7;
    }

    .icon-btn:focus-visible,
    .tab-btn:focus-visible,
    .chip:focus-visible,
    .history-item:focus-visible,
    .btn:focus-visible,
    .btn-close:focus-visible {
      outline: 2px solid #6366f1;
      outline-offset: 2px;
    }

    .form-group > .field-caption {
      display: block;
      font-size: 12px;
      color: #a0aec0;
      margin: 12px 0 8px;
    }

    .address-input.dim {
      opacity: 0.55;
    }

    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 10px;
    }

    .chip {
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid rgba(255, 255, 255, 0.08);
      color: #cbd5e0;
      padding: 4px 10px;
      border-radius: 999px;
      font-family: inherit;
      font-size: 12px;
      cursor: pointer;
      transition: all 0.2s;
    }

    .chip:hover {
      background: rgba(255, 255, 255, 0.08);
    }

    .chip.selected {
      background: rgba(99, 102, 241, 0.15);
      border-color: rgba(99, 102, 241, 0.4);
      color: #edf2f7;
    }

    .tab-type-selector.spaced {
      margin: 12px 0 0;
    }

    .scope-hint {
      margin: 10px 0 0;
      font-size: 12px;
      line-height: 1.5;
      color: #a0aec0;
    }

    .scope-hint.warn {
      color: #f6ad55;
    }

    .history {
      margin-top: 14px;
    }

    .history-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 8px;
    }

    .history-title {
      font-size: 12px;
      color: #a0aec0;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    .history-grid {
      display: grid;
      grid-template-columns: repeat(7, 1fr);
      gap: 8px;
    }

    .history-item {
      aspect-ratio: 1;
      padding: 6px;
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid rgba(255, 255, 255, 0.06);
      border-radius: 8px;
      cursor: pointer;
      transition: all 0.2s;
    }

    .history-item:hover {
      background: rgba(255, 255, 255, 0.1);
    }

    .history-item.selected {
      background: rgba(99, 102, 241, 0.15);
      border-color: rgba(99, 102, 241, 0.5);
    }

    .history-item img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: contain;
    }

    .history-empty {
      margin: 0;
      font-size: 12px;
      color: #718096;
    }

    .hidden {
      display: none !important;
    }
  `;

function drawModal({ applied, tempRules, rules, pageUrl }) {
  let root = document.getElementById('tab-master-customizer-root');
  if (root) {
    root.remove();
  }

  root = document.createElement('div');
  root.id = 'tab-master-customizer-root';
  root.style.position = 'fixed';
  root.style.top = '0';
  root.style.left = '0';
  root.style.width = '100vw';
  root.style.height = '100vh';
  root.style.zIndex = '999999999';
  root.style.display = 'flex';
  root.style.alignItems = 'center';
  root.style.justifyContent = 'center';
  document.documentElement.appendChild(root);

  const shadow = root.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = MODAL_CSS;
  shadow.appendChild(style);

  const container = document.createElement('div');
  container.className = 'overlay';

  const matchedRule = applied ? applied.rule : null;
  const prefilledIconType = matchedRule ? (matchedRule.actionIconType || 'emoji') : 'emoji';
  const prefilledIconValue = matchedRule ? (matchedRule.actionIconValue || '') : '';
  const scope = initialScope(applied, pageUrl);
  const levels = TabMasterRules.addressLevels(pageUrl);
  const fullAddress = TabMasterRules.pageAddress(pageUrl);

  // Only fixed text goes into the markup; everything that comes from a rule or the page is set below.
  container.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modalHeading">
      <div class="modal-header">
        <h2 id="modalHeading">Customize tab</h2>
        <div class="header-actions">
          <button class="icon-btn" id="shortcutBtn" type="button" title="Set a keyboard shortcut" aria-label="Set a keyboard shortcut">${MODAL_ICONS.keyboard}</button>
          <button class="btn-close" id="closeBtn" type="button" aria-label="Close">&times;</button>
        </div>
      </div>

      <div class="modal-body">
        <div class="form-group">
          <label for="tabTitleInput">Tab name</label>
          <input type="text" id="tabTitleInput" placeholder="Enter a tab name...">
        </div>

        <div class="form-group">
          <label>Tab icon</label>
          <div class="tab-type-selector">
            <button class="tab-btn" id="emojiTabBtn" type="button">Emoji</button>
            <button class="tab-btn" id="imageTabBtn" type="button">Custom image</button>
          </div>

          <div id="emojiSection" class="section-content">
            <div class="emoji-picker-container">
              <input type="text" id="emojiInput" placeholder="Enter an emoji, e.g. 🔥" maxlength="5" aria-label="Emoji">
              <div class="quick-emojis" id="quickEmojis"></div>
            </div>
          </div>

          <div id="imageSection" class="section-content">
            <div class="file-picker-container">
              <input type="file" id="imageFileInput" accept="image/png, image/jpeg, image/x-icon, image/svg+xml" aria-label="Icon image">
              <div id="modalImagePreview" class="image-preview"></div>
            </div>
            <div class="history" id="history">
              <div class="history-head">
                <span class="history-title">Recent images</span>
                <span class="header-actions">
                  <button class="icon-btn" id="historyToggleBtn" type="button"></button>
                  <button class="icon-btn" id="historyClearBtn" type="button" title="Clear image history" aria-label="Clear image history">${MODAL_ICONS.trash}</button>
                </span>
              </div>
              <div class="history-grid" id="historyGrid"></div>
              <p class="history-empty hidden" id="historyEmpty">Images you use for a tab show up here.</p>
            </div>
          </div>
        </div>

        <div class="form-group">
          <label for="addressInput">Apply to</label>
          <input type="text" id="addressInput" class="address-input" placeholder="e.g. website.com/section" spellcheck="false" autocomplete="off">
          <div class="chips" id="addressChips" role="group" aria-label="Shorten the address"></div>
          <div class="tab-type-selector spaced" id="modeSelector" role="group" aria-label="Which addresses the rule covers">
            <button class="tab-btn" type="button" data-mode="below">Page and below</button>
            <button class="tab-btn" type="button" data-mode="exact">This page only</button>
            <button class="tab-btn" type="button" data-mode="tab">Whole tab</button>
          </div>
          <p class="scope-hint" id="modeHint"></p>

          <span class="field-caption">Keep the rule</span>
          <div class="tab-type-selector" id="durationSelector" role="group" aria-label="How long the rule is kept">
            <button class="tab-btn" type="button" data-duration="temporary">Until this tab is closed</button>
            <button class="tab-btn" type="button" data-duration="permanent">Permanently</button>
          </div>
          <p class="scope-hint" id="statusHint" role="status"></p>
        </div>
      </div>

      <div class="modal-footer">
        <button class="btn btn-secondary" id="resetBtn" type="button" title="Remove the rule that applies to this tab">Reset</button>
        <div style="display: flex; gap: 10px;">
          <button class="btn btn-muted" id="cancelBtn" type="button">Cancel</button>
          <button class="btn btn-primary" id="saveBtn" type="button">Save</button>
        </div>
      </div>
    </div>
  `;
  shadow.appendChild(container);

  const $ = (id) => shadow.getElementById(id);
  const titleInput = $('tabTitleInput');
  const emojiTabBtn = $('emojiTabBtn');
  const imageTabBtn = $('imageTabBtn');
  const emojiSection = $('emojiSection');
  const imageSection = $('imageSection');
  const emojiInput = $('emojiInput');
  const imageFileInput = $('imageFileInput');
  const imagePreview = $('modalImagePreview');
  const addressInput = $('addressInput');
  const addressChips = $('addressChips');
  const modeHint = $('modeHint');
  const statusHint = $('statusHint');
  const overlay = shadow.querySelector('.overlay');

  titleInput.value = matchedRule ? (matchedRule.actionTitle || '') : '';
  emojiInput.value = prefilledIconType === 'emoji' ? prefilledIconValue : '';
  addressInput.value = scope.address;

  let uploadedImageDataUrl = prefilledIconType === 'image' ? prefilledIconValue : '';
  let mode = scope.mode;
  let duration = scope.duration;
  let iconType = prefilledIconType === 'image' ? 'image' : 'emoji';

  function cleanupModal() {
    document.removeEventListener('keydown', onEscape, true);
    root.remove();
  }

  function onEscape(e) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      cleanupModal();
    }
  }
  document.addEventListener('keydown', onEscape, true);

  // Keys typed in the window must not reach the keyboard shortcuts of the page behind it.
  ['keydown', 'keypress', 'keyup'].forEach((type) => container.addEventListener(type, (e) => e.stopPropagation()));

  // ---- keyboard shortcut button
  const shortcutBtn = $('shortcutBtn');
  chrome.runtime.sendMessage({ type: 'GET_SHORTCUT' }, (response) => {
    if (chrome.runtime.lastError) return;
    const label = response && response.shortcut
      ? `Keyboard shortcut: ${response.shortcut}. Click to change it.`
      : 'No keyboard shortcut set. Click to choose one.';
    shortcutBtn.title = label;
    shortcutBtn.setAttribute('aria-label', label);
  });
  shortcutBtn.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'OPEN_SHORTCUT_SETTINGS' }, () => void chrome.runtime.lastError);
  });

  $('closeBtn').addEventListener('click', cleanupModal);
  $('cancelBtn').addEventListener('click', cleanupModal);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) {
      cleanupModal();
    }
  });

  // ---- icon: emoji or image
  const QUICK_EMOJIS = ['🚀', '🔥', '💻', '📊', '📝', '🛠️', '💡', '🔒', '🎨', '💬'];
  const quickEmojis = $('quickEmojis');
  QUICK_EMOJIS.forEach((emoji) => {
    const elem = document.createElement('span');
    elem.className = 'quick-emoji';
    elem.textContent = emoji;
    elem.addEventListener('click', () => {
      emojiInput.value = emoji;
      syncQuickEmojis();
    });
    quickEmojis.appendChild(elem);
  });
  function syncQuickEmojis() {
    quickEmojis.querySelectorAll('.quick-emoji').forEach((elem) => {
      elem.classList.toggle('selected', elem.textContent === emojiInput.value);
    });
  }
  emojiInput.addEventListener('input', syncQuickEmojis);
  syncQuickEmojis();

  function renderIconTabs() {
    const emoji = iconType === 'emoji';
    emojiTabBtn.classList.toggle('active', emoji);
    imageTabBtn.classList.toggle('active', !emoji);
    emojiSection.classList.toggle('hidden', !emoji);
    imageSection.classList.toggle('hidden', emoji);
  }
  emojiTabBtn.addEventListener('click', () => { iconType = 'emoji'; renderIconTabs(); });
  imageTabBtn.addEventListener('click', () => { iconType = 'image'; renderIconTabs(); });
  renderIconTabs();

  function renderImagePreview() {
    imagePreview.textContent = '';
    if (uploadedImageDataUrl) {
      const img = document.createElement('img');
      img.src = uploadedImageDataUrl;
      img.alt = 'Selected icon';
      imagePreview.appendChild(img);
    } else {
      const placeholder = document.createElement('span');
      placeholder.className = 'preview-placeholder';
      placeholder.textContent = 'No image';
      imagePreview.appendChild(placeholder);
    }
  }
  renderImagePreview();

  imageFileInput.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      uploadedImageDataUrl = await TabMasterImages.downscale(await TabMasterImages.readFile(file));
    } catch (err) {
      console.warn('TabMaster: could not use this image.', err);
      uploadedImageDataUrl = '';
    }
    renderImagePreview();
    renderHistory();
  });

  // ---- recent images
  const historyToggleBtn = $('historyToggleBtn');
  const historyClearBtn = $('historyClearBtn');
  const historyGrid = $('historyGrid');
  const historyEmpty = $('historyEmpty');

  async function renderHistory() {
    const { shown, hidden } = await TabMasterImages.loadHistory();
    const toggleLabel = hidden ? 'Show recent images' : 'Hide recent images';
    historyToggleBtn.innerHTML = hidden ? MODAL_ICONS.eyeOff : MODAL_ICONS.eye;
    historyToggleBtn.title = toggleLabel;
    historyToggleBtn.setAttribute('aria-label', toggleLabel);
    historyToggleBtn.setAttribute('aria-pressed', String(!hidden));
    historyClearBtn.classList.toggle('hidden', hidden || shown.length === 0);
    historyGrid.classList.toggle('hidden', hidden || shown.length === 0);
    historyEmpty.classList.toggle('hidden', hidden || shown.length > 0);

    historyGrid.textContent = '';
    shown.forEach((dataUrl, index) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'history-item' + (dataUrl === uploadedImageDataUrl ? ' selected' : '');
      item.title = 'Use this image';
      item.setAttribute('aria-label', `Use recent image ${index + 1}`);
      const img = document.createElement('img');
      img.src = dataUrl;
      img.alt = '';
      item.appendChild(img);
      item.addEventListener('click', () => {
        uploadedImageDataUrl = dataUrl;
        renderImagePreview();
        renderHistory();
      });
      historyGrid.appendChild(item);
    });
  }
  historyToggleBtn.addEventListener('click', async () => {
    const { hidden } = await TabMasterImages.loadHistory();
    await TabMasterImages.setHistoryHidden(!hidden);
    renderHistory();
  });
  historyClearBtn.addEventListener('click', async () => {
    await TabMasterImages.clearHistory();
    renderHistory();
  });
  renderHistory();

  // ---- apply to: address, coverage and duration
  levels.forEach((level, index) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip';
    chip.textContent = level.label;
    chip.title = level.value;
    chip.dataset.value = level.value;
    // The longest chip is the page itself, every shorter one stands for a section above it.
    chip.addEventListener('click', () => {
      addressInput.value = level.value;
      mode = index === levels.length - 1 ? 'exact' : 'below';
      renderScope();
    });
    addressChips.appendChild(chip);
  });
  addressChips.classList.toggle('hidden', levels.length < 2);

  const MODE_HINTS = {
    below: 'Applies to this address and every page below it, for example all pages of a section.',
    exact: 'Applies to this exact address only, not to pages below it.',
    tab: 'Applies to every page you open in this tab, whatever its address.'
  };

  function currentCondition() {
    return mode === 'tab'
      ? { conditionType: TabMasterRules.TAB, conditionValue: '' }
      : TabMasterRules.ruleFromScope(mode, addressInput.value);
  }

  function renderScope() {
    shadow.querySelectorAll('[data-mode]').forEach((btn) => btn.classList.toggle('active', btn.dataset.mode === mode));
    shadow.querySelectorAll('[data-duration]').forEach((btn) => btn.classList.toggle('active', btn.dataset.duration === duration));
    addressInput.classList.toggle('dim', mode === 'tab');
    const typed = TabMasterRules.normalizeAddress(addressInput.value);
    addressChips.querySelectorAll('.chip').forEach((chip) => chip.classList.toggle('selected', chip.dataset.value === typed));
    modeHint.textContent = MODE_HINTS[mode];

    const condition = currentCondition();
    let message;
    let warn = false;
    if (mode !== 'tab' && !condition.conditionValue) {
      message = 'Enter the address this rule should apply to.';
      warn = true;
    } else if (mode !== 'tab' && !TabMasterRules.matches(condition, window.location.href)) {
      message = 'This address does not match the page you are on, so the rule will not apply here.';
      warn = true;
    } else {
      const existing = (duration === 'temporary' ? tempRules : rules)
        .some((rule) => TabMasterRules.scopeKey(rule) === TabMasterRules.scopeKey(condition));
      message = (existing ? 'Updates the existing rule for this address.' : 'Adds a new rule. Your other rules stay as they are.')
        + ' If several rules match a page, the most specific address wins.';
    }
    statusHint.textContent = message;
    statusHint.classList.toggle('warn', warn);
  }

  shadow.querySelectorAll('[data-mode]').forEach((btn) => btn.addEventListener('click', () => {
    mode = btn.dataset.mode;
    if (mode === 'tab') duration = 'temporary'; // a rule for every page cannot be permanent
    renderScope();
  }));
  shadow.querySelectorAll('[data-duration]').forEach((btn) => btn.addEventListener('click', () => {
    duration = btn.dataset.duration;
    if (duration === 'permanent' && mode === 'tab') mode = 'below';
    renderScope();
  }));
  addressInput.addEventListener('input', () => {
    if (mode === 'tab') mode = 'below';
    renderScope();
  });
  renderScope();

  // ---- reset and save
  $('resetBtn').addEventListener('click', () => {
    if (!applied) {
      cleanupModal();
      return;
    }
    if (applied.temporary) {
      chrome.runtime.sendMessage({ type: 'CLEAR_TEMP_RULE', keys: [TabMasterRules.scopeKey(applied.rule)] }, cleanupModal);
      return;
    }
    chrome.storage.local.get(['rules'], (result) => {
      const remaining = (result.rules || []).filter((r) => r.id !== applied.rule.id);
      chrome.storage.local.set({ rules: remaining }, cleanupModal);
    });
  });

  function saveRule() {
    const condition = currentCondition();
    if (mode !== 'tab' && !condition.conditionValue) {
      addressInput.focus();
      return;
    }

    const isImage = iconType === 'image';
    const rule = {
      ...condition,
      actionTitle: titleInput.value.trim(),
      actionIconType: isImage ? 'image' : 'emoji',
      actionIconValue: isImage ? uploadedImageDataUrl : emojiInput.value.trim()
    };
    if (isImage && rule.actionIconValue) TabMasterImages.addToHistory(rule.actionIconValue);

    if (duration === 'temporary') {
      chrome.runtime.sendMessage({ type: 'SET_TEMP_RULE', rule }, cleanupModal);
      return;
    }

    chrome.storage.local.get(['rules'], (result) => {
      const key = TabMasterRules.scopeKey(rule);
      const current = result.rules || [];
      const index = current.findIndex((r) => TabMasterRules.scopeKey(r) === key);
      // A rule for the same address is updated in place, a new address adds another rule.
      const next = current.filter((r, i) => i === index || TabMasterRules.scopeKey(r) !== key);
      if (index >= 0) next[next.indexOf(current[index])] = { ...rule, id: current[index].id };
      else next.unshift({ ...rule, id: 'rule_' + Date.now() + '_' + Math.random().toString(36).slice(2, 11) });

      chrome.storage.local.set({ rules: next }, () => {
        // A temporary rule for the same address or the whole tab would hide what was just saved.
        chrome.runtime.sendMessage({ type: 'CLEAR_TEMP_RULE', keys: [key, TabMasterRules.TAB] }, cleanupModal);
      });
    });
  }
  $('saveBtn').addEventListener('click', saveRule);
  titleInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') saveRule();
  });
  titleInput.focus();
}
