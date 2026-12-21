document.addEventListener('DOMContentLoaded', () => {
  // Elements
  const rulesList = document.getElementById('rulesList');
  const emptyState = document.getElementById('emptyState');
  
  const addRuleBtn = document.getElementById('addRuleBtn');
  const ruleModal = document.getElementById('ruleModal');
  const closeModalBtn = document.getElementById('closeModalBtn');
  const cancelRuleBtn = document.getElementById('cancelRuleBtn');
  const saveRuleBtn = document.getElementById('saveRuleBtn');
  
  const ruleForm = document.getElementById('ruleForm');
  const conditionType = document.getElementById('conditionType');
  const conditionValue = document.getElementById('conditionValue');
  const actionTitle = document.getElementById('actionTitle');
  const actionEmoji = document.getElementById('actionEmoji');
  const actionImage = document.getElementById('actionImage');
  const imagePreview = document.getElementById('imagePreview');
  const modalTitle = document.getElementById('modalTitle');
  
  const radioIconEmoji = document.querySelector('input[name="iconType"][value="emoji"]');
  const radioIconImage = document.querySelector('input[name="iconType"][value="image"]');
  const radioIconIcon = document.querySelector('input[name="iconType"][value="icon"]');
  const iconInputGroup = document.getElementById('iconInputGroup');
  const iconPicker = TabMasterIcons.createPicker();
  iconInputGroup.appendChild(iconPicker.element);
  const emojiInputGroup = document.getElementById('emojiInputGroup');
  const imageInputGroup = document.getElementById('imageInputGroup');

  // New Genenral Tab Elements
  const navRules = document.getElementById('navRules');
  const navGeneral = document.getElementById('navGeneral');
  const rulesSection = document.getElementById('rulesSection');
  const generalSection = document.getElementById('generalSection');
  const syncToggle = document.getElementById('syncToggle');
  const exportBtn = document.getElementById('exportBtn');
  const importMergeBtn = document.getElementById('importMergeBtn');
  const importOverwriteBtn = document.getElementById('importOverwriteBtn');
  const importFileInput = document.getElementById('importFileInput');

  // Keyboard shortcut and image history settings
  const shortcutValue = document.getElementById('shortcutValue');
  const shortcutBtn = document.getElementById('shortcutBtn');
  const historyToggle = document.getElementById('historyToggle');
  const historyCount = document.getElementById('historyCount');
  const historyClearBtn = document.getElementById('historyClearBtn');

  let currentRules = [];
  let editingRuleId = null;
  let currentImageBase64 = '';
  let isSyncEnabled = false;
  let importMode = 'merge';

  // Initialization
  loadRules();
  
  chrome.storage.local.get(['syncEnabled'], (res) => {
    isSyncEnabled = !!res.syncEnabled;
    syncToggle.checked = isSyncEnabled;
    renderRules(); // the "this device only" badges depend on this setting
  });

  // Listen for background updates
  chrome.storage.onChanged.addListener((changes, space) => {
    if (space === 'local' && changes.rules) {
      loadRules(); // reload if background synced new rules
    }
  });

  const emojiHint = document.getElementById('emojiHint');
  emojiHint.textContent = TabMasterIcons.emojiPickerHint();
  emojiHint.classList.toggle('hidden', !emojiHint.textContent);

  loadShortcut();
  loadHistorySettings();

  chrome.storage.onChanged.addListener((changes, space) => {
    if (space === 'local' && (changes[TabMasterImages.HISTORY_KEY] || changes[TabMasterImages.HIDDEN_KEY])) {
      loadHistorySettings();
    }
  });

  // ====== Event Listeners ======

  addRuleBtn.addEventListener('click', () => {
    openModal();
  });

  closeModalBtn.addEventListener('click', closeModal);
  cancelRuleBtn.addEventListener('click', closeModal);
  
  // close modal on click outside
  ruleModal.addEventListener('click', (e) => {
    if (e.target === ruleModal) closeModal();
  });

  // Tab Switching
  navRules.addEventListener('click', (e) => {
    e.preventDefault();
    navRules.classList.add('active');
    navGeneral.classList.remove('active');
    rulesSection.classList.remove('hidden');
    generalSection.classList.add('hidden');
  });

  navGeneral.addEventListener('click', (e) => {
    e.preventDefault();
    navGeneral.classList.add('active');
    navRules.classList.remove('active');
    generalSection.classList.remove('hidden');
    rulesSection.classList.add('hidden');
  });

  // Sync Toggle
  syncToggle.addEventListener('change', async (e) => {
    isSyncEnabled = e.target.checked;
    
    // Prompt user to convert Image rules to Emoji rules when enabling sync
    if (isSyncEnabled) {
      let modified = false;
      for (const rule of currentRules) {
        if (rule.actionIconType === 'image') {
          const ans = prompt(`The rule for "${rule.conditionValue}" uses a custom image, which cannot be synced.\n\nEnter a fallback emoji to replace the image so it can be synced, or leave blank to keep it as a local-only image:`);
          if (ans && ans.trim() !== '') {
            rule.actionIconType = 'emoji';
            rule.actionIconValue = ans.trim();
            modified = true;
          }
        }
      }
      if (modified) {
        await new Promise(r => chrome.storage.local.set({ rules: currentRules }, r));
      }
    }

    chrome.storage.local.set({ syncEnabled: isSyncEnabled }, () => {
      if (isSyncEnabled) {
        chrome.runtime.sendMessage({ type: 'FORCE_SYNC_PUSH' });
      }
      renderRules(); // re-render to show/hide the local-only badges
    });
  });

  // Export
  exportBtn.addEventListener('click', () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(currentRules, null, 2));
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute("href", dataStr);
    downloadAnchorNode.setAttribute("download", "tabmaster-rules.json");
    document.body.appendChild(downloadAnchorNode); 
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
  });

  // Import
  importMergeBtn.addEventListener('click', () => {
    importMode = 'merge';
    importFileInput.click();
  });

  importOverwriteBtn.addEventListener('click', () => {
    if(confirm("Are you sure? This will delete all your current rules and replace them with the backup file.")) {
      importMode = 'overwrite';
      importFileInput.click();
    }
  });

  importFileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const importedRules = JSON.parse(event.target.result);
        if (!Array.isArray(importedRules)) throw new Error("Invalid format");
        
        if (importMode === 'overwrite') {
          currentRules = importedRules;
        } else {
          // Merge mode
          const mergedDict = {};
          // Load existing rules into dictionary
          currentRules.forEach(r => mergedDict[r.conditionType + '_' + r.conditionValue] = r);
          // Overwrite/merge imported rules
          importedRules.forEach(r => {
            const key = r.conditionType + '_' + r.conditionValue;
            if (mergedDict[key]) {
              r.id = mergedDict[key].id; // Keep original ID if condition is duplicate
            }
            mergedDict[key] = r;
          });
          currentRules = Object.values(mergedDict);
        }

        chrome.storage.local.set({ rules: currentRules }, () => {
          renderRules();
          alert(importMode === 'overwrite' ? "Rules overwritten fully!" : "Rules merged and duplicates removed!");
          importFileInput.value = ''; // reset
        });

      } catch (err) {
        alert("Error parsing JSON file. Please ensure it's a valid TabMaster backup.");
        console.error(err);
      }
    };
    reader.readAsText(file);
  });

  // Toggle Icon Input Type
  function showIconInput(type) {
    emojiInputGroup.classList.toggle('hidden', type !== 'emoji');
    iconInputGroup.classList.toggle('hidden', type !== 'icon');
    imageInputGroup.classList.toggle('hidden', type !== 'image');
  }
  [radioIconEmoji, radioIconIcon, radioIconImage].forEach((radio) => {
    radio.addEventListener('change', () => showIconInput(radio.value));
  });

  // Image Upload Handler
  actionImage.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) {
      currentImageBase64 = '';
      imagePreview.innerHTML = '<span class="preview-placeholder">No image selected</span>';
      return;
    }
    try {
      // Scaled down to 64x64 at most to stay clear of the browser storage quota
      currentImageBase64 = await TabMasterImages.downscale(await TabMasterImages.readFile(file));
      imagePreview.innerHTML = `<img src="${currentImageBase64}" alt="Preview" />`;
    } catch (err) {
      console.warn('TabMaster: could not use this image.', err);
      currentImageBase64 = '';
      imagePreview.innerHTML = '<span class="preview-placeholder">This image could not be read</span>';
    }
  });

  // Keyboard shortcut: the browser keeps the assignment, so the button opens its shortcuts page.
  shortcutBtn.addEventListener('click', () => {
    const scheme = /\bEdg\//.test(navigator.userAgent) ? 'edge' : 'chrome';
    chrome.tabs.create({ url: scheme + '://extensions/shortcuts' });
  });
  window.addEventListener('focus', loadShortcut); // come back from the shortcuts page and see the change

  // Image history
  historyToggle.addEventListener('change', () => TabMasterImages.setHistoryHidden(!historyToggle.checked));
  historyClearBtn.addEventListener('click', async () => {
    if (confirm('Clear the history of recently used images? Your rules keep their icons.')) {
      await TabMasterImages.clearHistory();
    }
  });

  // Save Rule
  saveRuleBtn.addEventListener('click', saveRule);


  // ====== Core Functions ======

  function loadShortcut() {
    chrome.commands.getAll((commands) => {
      const command = (commands || []).find((c) => c.name === 'set-rule');
      const shortcut = command && command.shortcut;
      shortcutValue.textContent = shortcut || 'Not set';
      shortcutValue.classList.toggle('unset', !shortcut);
    });
  }

  async function loadHistorySettings() {
    const { all, hidden } = await TabMasterImages.loadHistory();
    historyToggle.checked = !hidden;
    historyCount.textContent = `Currently saved: ${all.length}.`;
    historyClearBtn.disabled = all.length === 0;
  }

  function loadRules() {
    chrome.storage.local.get(['rules'], (result) => {
      currentRules = result.rules || [];
      renderRules();
    });
  }

  function renderRules() {
    rulesList.innerHTML = '';
    
    if (currentRules.length === 0) {
      emptyState.classList.remove('hidden');
    } else {
      emptyState.classList.add('hidden');
      
      currentRules.forEach(rule => {
        const li = document.createElement('li');
        li.className = 'rule-item';
        
        // Build preview icon. Rule values can come from an imported backup, so
        // they are escaped before being placed in markup.
        let iconHtml = '';
        if (rule.actionIconType === 'emoji') {
          iconHtml = escapeHtml(rule.actionIconValue || '📄');
        } else if (rule.actionIconType === 'image') {
          iconHtml = `<img src="${escapeHtml(rule.actionIconValue)}" alt="">`;
        }
        const isBuiltIn = rule.actionIconType === 'icon' && TabMasterIcons.has(rule.actionIconValue);

        // Build Title snippet
        const titleSnippet = rule.actionTitle
          ? `Rename to <strong>${escapeHtml(rule.actionTitle)}</strong>`
          : `Keep original name`;

        const conditionMap = {
          'startsWith': 'Starts with',
          'endsWith': 'Ends with',
          'contains': 'Contains',
          'notContains': 'Does not contain',
          'exact': 'Exactly',
          'urlPrefix': 'Within',
          'urlExact': 'The page'
        };

        const isLocalOnly = isSyncEnabled && rule.actionIconType === 'image';
        const syncBadge = isLocalOnly ? `<span class="badge-warn" title="Custom images are not synced">This device only</span>` : '';

        li.innerHTML = `
          <div class="rule-info">
            <div class="rule-icon-preview">
              ${iconHtml}
            </div>
            <div class="rule-details">
              <h4>${titleSnippet}</h4>
              <div>
                <span class="url-match" title="${escapeHtml(rule.conditionValue)}">${escapeHtml(conditionMap[rule.conditionType] || rule.conditionType)}: ${escapeHtml(rule.conditionValue)}</span>
                ${syncBadge}
              </div>
            </div>
          </div>
          <div class="rule-actions">
            <button class="btn-icon edit-btn" title="Edit rule" aria-label="Edit rule">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 13.5l.6-3 7.8-7.8a1.4 1.4 0 012 2L5.1 12.5l-2.6 1z"/></svg>
            </button>
            <button class="btn-icon danger delete-btn" title="Delete rule" aria-label="Delete rule">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 4h11M6 4V2.5h4V4M4 4l.6 9.5h6.8L12 4M6.5 7v4M9.5 7v4"/></svg>
            </button>
          </div>
        `;

        if (isBuiltIn) {
          li.querySelector('.rule-icon-preview').appendChild(TabMasterIcons.createBadge(rule.actionIconValue, rule.actionIconColor, 24));
        }
        li.querySelector('.edit-btn').addEventListener('click', () => editRule(rule.id));
        li.querySelector('.delete-btn').addEventListener('click', () => deleteRule(rule.id));

        rulesList.appendChild(li);
      });
    }
  }

  function openModal(rule = null) {
    ruleForm.reset();
    iconPicker.set({ id: '', color: TabMasterIcons.DEFAULT_COLOR });
    imagePreview.innerHTML = '<span class="preview-placeholder">No image selected</span>';
    currentImageBase64 = '';

    if (rule) {
      modalTitle.textContent = 'Edit Rule';
      editingRuleId = rule.id;
      conditionType.value = rule.conditionType;
      conditionValue.value = rule.conditionValue;
      actionTitle.value = rule.actionTitle;

      if (rule.actionIconType === 'emoji') {
        radioIconEmoji.checked = true;
        actionEmoji.value = rule.actionIconValue;
        showIconInput('emoji');
      } else if (rule.actionIconType === 'icon') {
        radioIconIcon.checked = true;
        iconPicker.set({ id: rule.actionIconValue, color: rule.actionIconColor });
        showIconInput('icon');
      } else {
        radioIconImage.checked = true;
        currentImageBase64 = rule.actionIconValue;
        imagePreview.innerHTML = `<img src="${currentImageBase64}" alt="Preview" />`;
        showIconInput('image');
      }
    } else {
      modalTitle.textContent = 'New rule';
      editingRuleId = null;
      radioIconEmoji.checked = true;
      showIconInput('emoji');
    }

    ruleModal.classList.remove('hidden');
  }

  function closeModal() {
    ruleModal.classList.add('hidden');
    editingRuleId = null;
  }

  function saveRule(e) {
    e.preventDefault();

    const cVal = conditionValue.value.trim();
    if (!cVal) {
      alert('Please enter a URL condition value.');
      return;
    }

    const iconType = radioIconEmoji.checked ? 'emoji' : radioIconIcon.checked ? 'icon' : 'image';
    const newRule = {
      id: editingRuleId || generateId(),
      conditionType: conditionType.value,
      conditionValue: cVal,
      actionTitle: actionTitle.value.trim(),
      actionIconType: iconType,
      actionIconValue: iconType === 'emoji' ? actionEmoji.value.trim() : iconType === 'icon' ? iconPicker.value.id : currentImageBase64
    };
    if (iconType === 'icon') newRule.actionIconColor = iconPicker.value.color;

    if (editingRuleId) {
      const index = currentRules.findIndex(r => r.id === editingRuleId);
      if (index !== -1) currentRules[index] = newRule;
    } else {
      currentRules.push(newRule);
    }

    chrome.storage.local.set({ rules: currentRules }, () => {
      if (chrome.runtime.lastError) {
        alert("Could not save the rule: " + chrome.runtime.lastError.message + "\nThe browser storage may be full. Try a smaller image.");
        return;
      }
      if (newRule.actionIconType === 'image') TabMasterImages.addToHistory(newRule.actionIconValue);
      renderRules();
      closeModal();
    });
  }

  function editRule(id) {
    const rule = currentRules.find(r => r.id === id);
    if (rule) openModal(rule);
  }

  function deleteRule(id) {
    if (confirm('Are you sure you want to delete this rule?')) {
      currentRules = currentRules.filter(r => r.id !== id);
      chrome.storage.local.set({ rules: currentRules }, () => {
        renderRules();
      });
    }
  }

  function generateId() {
    return Math.random().toString(36).substr(2, 9);
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

});
