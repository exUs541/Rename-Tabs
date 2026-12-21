/**
 * Rule matching shared by the content script, the service worker, the popup and the dashboard.
 *
 * A rule is { id, conditionType, conditionValue, actionTitle, actionIconType, actionIconValue }.
 * Besides the original condition types (startsWith, endsWith, contains, notContains, exact),
 * two address-aware types are used by the customize window:
 *
 *   urlPrefix  the address is the given one or anything below it ("site.com/a" matches
 *              "site.com/a" and "site.com/a/b", but not "site.com/ab")
 *   urlExact   the address is exactly the given one
 *
 * Both ignore the scheme (http or https), a leading "www.", a trailing slash and the #fragment.
 *
 * Temporary rules live under a tab id and vanish when the tab closes. They use the same shape,
 * plus the condition type "tab", which means "every page in this tab".
 */
(function (root) {
  'use strict';

  const TAB = 'tab';

  // Address without scheme, "www.", fragment and trailing slash, in lower case.
  function normalizeAddress(value) {
    return String(value == null ? '' : value)
      .trim()
      .toLowerCase()
      .replace(/^[a-z][a-z0-9+.-]*:\/\//, '')
      .replace(/^www\./, '')
      .replace(/#.*$/, '')
      .replace(/\/+(?=\?|$)/, '');
  }

  // The address of a page the way rules store it: host, path and query.
  function pageAddress(url) {
    return normalizeAddress(url);
  }

  function isWithin(address, base) {
    const a = normalizeAddress(address);
    const b = normalizeAddress(base);
    if (!b) return false;
    if (a === b) return true;
    if (a.startsWith(b + '/') || a.startsWith(b + '?')) return true;
    return b.includes('?') && a.startsWith(b + '&');
  }

  function matches(rule, url) {
    if (!rule || typeof rule.conditionValue !== 'string') return false;
    const value = rule.conditionValue;
    switch (rule.conditionType) {
      case 'urlPrefix': return isWithin(url, value);
      case 'urlExact': return !!value.trim() && normalizeAddress(url) === normalizeAddress(value);
      default: break;
    }
    const lowerUrl = String(url).toLowerCase();
    const lowerValue = value.toLowerCase();
    switch (rule.conditionType) {
      case 'startsWith': return lowerUrl.startsWith(lowerValue);
      case 'endsWith': return lowerUrl.endsWith(lowerValue);
      case 'contains': return lowerUrl.includes(lowerValue);
      case 'notContains': return !lowerUrl.includes(lowerValue);
      case 'exact': return lowerUrl === lowerValue;
      default: return false;
    }
  }

  // How narrow a rule is. When several rules match a page, the narrowest one wins.
  function specificity(rule) {
    const length = normalizeAddress(rule.conditionValue).length;
    switch (rule.conditionType) {
      case TAB: return Number.MAX_SAFE_INTEGER;
      case 'exact':
      case 'urlExact': return 3e6 + length;
      case 'startsWith':
      case 'urlPrefix': return 1e6 + length;
      default: return 0;
    }
  }

  /**
   * Chooses the rule that applies to a page: the most specific match wins, a temporary rule beats a
   * saved one of the same specificity, and the list order decides any remaining tie.
   * Returns { rule, temporary } or null.
   */
  function pickRule(temporaryRules, savedRules, url) {
    let best = null;
    let bestScore = -1;
    const consider = (rule, temporary) => {
      const applies = rule.conditionType === TAB ? temporary : matches(rule, url);
      if (!applies) return;
      const score = specificity(rule);
      if (score > bestScore) {
        best = { rule, temporary };
        bestScore = score;
      }
    };
    (temporaryRules || []).forEach((rule) => consider(rule, true));
    (savedRules || []).forEach((rule) => consider(rule, false));
    return best;
  }

  // Temporary rules were once stored as a single rule without a condition.
  function tempRulesOf(stored) {
    if (!stored) return [];
    const list = Array.isArray(stored) ? stored : [stored];
    return list.map((rule) => (rule.conditionType ? rule : { ...rule, conditionType: TAB, conditionValue: '' }));
  }

  // Describes a rule in the terms of the customize window: { mode: 'below' | 'exact', address }.
  // Returns null for rules that window cannot express (ends with, does not contain, ...).
  function toAddressScope(rule) {
    const value = rule.conditionValue || '';
    switch (rule.conditionType) {
      case 'urlPrefix':
      case 'startsWith': return { mode: 'below', address: normalizeAddress(value) };
      case 'urlExact':
      case 'exact': return { mode: 'exact', address: normalizeAddress(value) };
      case 'contains':
        // The former "whole website" option saved the bare host name.
        return /^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?$/i.test(value.trim())
          ? { mode: 'below', address: normalizeAddress(value) }
          : null;
      default: return null;
    }
  }

  // Two rules with the same key cover the same pages and replace each other.
  function scopeKey(rule) {
    if (rule.conditionType === TAB) return TAB;
    const scope = toAddressScope(rule);
    return scope ? scope.mode + ':' + scope.address : rule.conditionType + ':' + String(rule.conditionValue).toLowerCase();
  }

  function ruleFromScope(mode, address) {
    return { conditionType: mode === 'exact' ? 'urlExact' : 'urlPrefix', conditionValue: normalizeAddress(address) };
  }

  // Every level of an address, shortest first: site.com, site.com/a, site.com/a/b, ...
  function addressLevels(url) {
    const address = pageAddress(url);
    if (!address) return [];
    const [path, query] = address.split(/\?(.*)/s);
    const parts = path.split('/');
    const levels = [];
    for (let i = 1; i <= parts.length; i++) {
      levels.push({ value: parts.slice(0, i).join('/'), label: i === 1 ? parts[0] : '/' + parts[i - 1] });
    }
    if (query) levels.push({ value: address, label: '?' + query });
    return levels;
  }

  root.TabMasterRules = {
    TAB, normalizeAddress, pageAddress, isWithin, matches, specificity, pickRule,
    tempRulesOf, toAddressScope, scopeKey, ruleFromScope, addressLevels
  };
})(globalThis);
