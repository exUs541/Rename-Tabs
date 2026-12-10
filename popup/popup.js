document.addEventListener('DOMContentLoaded', () => {
  const openSettingsBtn = document.getElementById('openSettingsBtn');
  const quickAddForm = document.getElementById('quickAddForm');
  const conditionType = document.getElementById('conditionType');
  const conditionValue = document.getElementById('conditionValue');
  const suggestionsContainer = document.getElementById('suggestions');
  const actionTitle = document.getElementById('actionTitle');
  const actionEmoji = document.getElementById('actionEmoji');
  const successMessage = document.getElementById('successMessage');
  const saveRuleBtn = document.getElementById('saveRuleBtn');
  const deleteRuleBtn = document.getElementById('deleteRuleBtn');
  const tempNote = document.getElementById('tempNote');
  const removedNote = document.getElementById('removedNote');
  const undoBtn = document.getElementById('undoBtn');

  document.getElementById('version').textContent = 'v' + chrome.runtime.getManifest().version;

  // Master switch: while it is off Tab Master leaves every tab title and icon alone.
  const masterToggle = document.getElementById('masterToggle');
  const offNote = document.getElementById('offNote');
  const mainContent = document.getElementById('mainContent');
  function renderEnabled(on) {
    masterToggle.checked = on;
    document.body.classList.toggle('ext-off', !on);
    offNote.classList.toggle('hidden', on);
    mainContent.inert = !on;
    saveRuleBtn.disabled = !on;
    deleteRuleBtn.disabled = !on;
  }
  chrome.storage.local.get(['extensionEnabled'], (stored) => renderEnabled(stored.extensionEnabled !== false));
  masterToggle.addEventListener('change', () => chrome.storage.local.set({ extensionEnabled: masterToggle.checked }));
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.extensionEnabled) renderEnabled(changes.extensionEnabled.newValue !== false);
  });

  let editingRuleId = null;
  let originalMatchedRule = null;
  let currentActiveUrl = '';
  let currentTabId = null;
  let tempRule = null; // set from the right-click menu for this tab only
  let removed = null;  // what the last delete took away, for Undo

  // Open settings dashboard
  openSettingsBtn.addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });

  function renderSuggestions(type) {
    if (!currentActiveUrl) return;
    suggestionsContainer.innerHTML = '';
    suggestionsContainer.classList.add('hidden');

    let suggestions = [];
    try {
      const urlObj = new URL(currentActiveUrl);
      const origin = urlObj.origin; 
      const host = urlObj.hostname; 
      const domain = host.replace('www.', ''); 

      if (type === 'startsWith') {
        suggestions.push(origin);
        suggestions.push(origin + '/');
        const segments = urlObj.pathname.split('/').filter(Boolean);
        if (segments.length > 0) {
          suggestions.push(origin + '/' + segments[0]);
        }
      } else if (type === 'contains') {
        suggestions.push(domain);
        suggestions.push(host);
        if (urlObj.pathname.length > 1) {
           const segments = urlObj.pathname.split('/').filter(Boolean);
           if (segments.length > 0) suggestions.push(segments[0]);
           if (segments.length > 1) suggestions.push(segments[segments.length - 1]);
        }
      } else if (type === 'endsWith') {
        if (urlObj.pathname.length > 1) suggestions.push(urlObj.pathname);
      }
    } catch(e) {}

    // Filter unique and non-empty
    suggestions = [...new Set(suggestions)].filter(Boolean);

    if (suggestions.length > 0) {
      document.querySelector('.input-row').style.marginBottom = "4px";
      suggestions.forEach(s => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'suggestion-chip';
        chip.textContent = s;
        chip.title = s; // for tooltip
        chip.addEventListener('click', () => {
          conditionValue.value = s;
        });
        suggestionsContainer.appendChild(chip);
      });
      suggestionsContainer.classList.remove('hidden');
    }
  }

  conditionType.addEventListener('change', (e) => {
    renderSuggestions(e.target.value);
  });

  function findMatchingRule(rules, url) {
    const lowerUrl = url.toLowerCase();
    return rules.find((rule) => {
      const condition = rule.conditionValue.toLowerCase();
      switch (rule.conditionType) {
        case 'startsWith': return lowerUrl.startsWith(condition);
        case 'endsWith': return lowerUrl.endsWith(condition);
        case 'contains': return lowerUrl.includes(condition);
        case 'notContains': return !lowerUrl.includes(condition);
        case 'exact': return lowerUrl === condition;
        default: return false;
      }
    }) || null;
  }

  // Fill the form with the rule that applies to this tab, or with defaults for a new one.
  function showTabRule() {
    chrome.storage.local.get(['rules', 'tempTabRules'], (result) => {
      const rule = findMatchingRule(result.rules || [], currentActiveUrl);
      originalMatchedRule = rule;
      editingRuleId = rule ? rule.id : null;
      tempRule = (result.tempTabRules || {})[currentTabId] || null;

      conditionType.value = rule ? rule.conditionType : 'exact';
      conditionValue.value = rule ? rule.conditionValue : currentActiveUrl;
      actionTitle.value = rule ? rule.actionTitle || '' : '';
      actionEmoji.value = rule && rule.actionIconType === 'emoji' ? rule.actionIconValue || '' : '';

      const label = rule ? 'Update rule' : 'Save rule';
      saveRuleBtn.title = label;
      saveRuleBtn.setAttribute('aria-label', label);
      deleteRuleBtn.classList.toggle('hidden', !rule && !tempRule);
      tempNote.classList.toggle('hidden', !tempRule);

      renderSuggestions(conditionType.value);
    });
  }

  // Fetch current tab URL
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs && tabs.length > 0) {
      currentActiveUrl = tabs[0].url;
      currentTabId = tabs[0].id;
      showTabRule();
    }
  });

  // Temporary rules live under the tab's id; content.js follows every change.
  function setTempRule(rule, done) {
    chrome.storage.local.get(['tempTabRules'], (result) => {
      const tempTabRules = result.tempTabRules || {};
      if (rule) tempTabRules[currentTabId] = rule;
      else delete tempTabRules[currentTabId];
      chrome.storage.local.set({ tempTabRules }, done);
    });
  }

  // Delete what is acting on this tab. A temporary rule wins over a saved one, as in content.js.
  deleteRuleBtn.addEventListener('click', () => {
    const done = () => {
      removedNote.classList.remove('hidden');
      showTabRule();
    };

    if (tempRule) {
      removed = { temp: tempRule };
      setTempRule(null, done);
      return;
    }

    chrome.storage.local.get(['rules'], (result) => {
      const rules = result.rules || [];
      const index = rules.findIndex(r => r.id === editingRuleId);
      if (index === -1) return;
      removed = { rule: rules[index], index };
      rules.splice(index, 1);
      chrome.storage.local.set({ rules }, done);
    });
  });

  undoBtn.addEventListener('click', () => {
    const last = removed;
    if (!last) return;
    removed = null;
    const done = () => {
      removedNote.classList.add('hidden');
      showTabRule();
    };

    if (last.temp) {
      setTempRule(last.temp, done);
      return;
    }

    chrome.storage.local.get(['rules'], (result) => {
      const rules = result.rules || [];
      rules.splice(last.index, 0, last.rule);
      chrome.storage.local.set({ rules }, done);
    });
  });

  // Handle save/update
  quickAddForm.addEventListener('submit', (e) => {
    e.preventDefault();

    const cVal = conditionValue.value.trim();
    if (!cVal) return;

    let iconType = 'emoji';
    let iconValue = actionEmoji.value.trim();

    // Preserve custom image if editing an existing image rule and the emoji input is left blank
    if (editingRuleId && originalMatchedRule) {
      if (originalMatchedRule.actionIconType === 'image' && !iconValue) {
        iconType = 'image';
        iconValue = originalMatchedRule.actionIconValue;
      }
    }

    const newRuleData = {
      id: editingRuleId || Math.random().toString(36).substr(2, 9),
      conditionType: conditionType.value,
      conditionValue: cVal,
      actionTitle: actionTitle.value.trim(),
      actionIconType: iconType,
      actionIconValue: iconValue
    };

    // Save to storage
    chrome.storage.local.get(['rules'], (result) => {
      let rules = result.rules || [];
      
      if (editingRuleId) {
        const index = rules.findIndex(r => r.id === editingRuleId);
        if (index !== -1) {
          rules[index] = newRuleData;
        } else {
          rules.push(newRuleData);
        }
      } else {
        rules.push(newRuleData);
      }
      
      chrome.storage.local.set({ rules }, () => {
        quickAddForm.classList.add('hidden');
        saveRuleBtn.classList.add('hidden');
        deleteRuleBtn.classList.add('hidden');
        removedNote.classList.add('hidden');
        successMessage.textContent = editingRuleId ? "Rule updated" : "Rule saved";
        successMessage.classList.remove('hidden');
        
        setTimeout(() => {
          window.close();
        }, 1200);
      });
    });
  });
});
