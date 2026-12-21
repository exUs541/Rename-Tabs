// Unit tests for lib/rules.js. Run with: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import '../lib/rules.js';

const R = globalThis.TabMasterRules;
const rule = (conditionType, conditionValue, extra = {}) => ({ id: conditionType + conditionValue, conditionType, conditionValue, ...extra });
const PAGE = 'https://www.website.com/module1/module2/whatever-this-is?x=1#top';

test('normalizeAddress drops scheme, www, fragment and trailing slash', () => {
  assert.equal(R.normalizeAddress('HTTPS://www.Website.com/a/'), 'website.com/a');
  assert.equal(R.normalizeAddress('http://site.com/?q=1'), 'site.com?q=1');
  assert.equal(R.normalizeAddress('site.com/a#frag'), 'site.com/a');
});

test('urlPrefix covers the address and everything below, on segment boundaries', () => {
  const r = rule('urlPrefix', 'website.com/module1');
  assert.ok(R.matches(r, PAGE));
  assert.ok(R.matches(r, 'http://website.com/module1'));
  assert.ok(R.matches(r, 'https://website.com/module1/'));
  assert.ok(!R.matches(r, 'https://website.com/module10'));
  assert.ok(!R.matches(r, 'https://other.com/?u=website.com/module1'));
  assert.ok(R.matches(rule('urlPrefix', 'website.com'), PAGE));
  assert.ok(!R.matches(rule('urlPrefix', ''), PAGE));
});

test('urlExact covers one address only', () => {
  const r = rule('urlExact', 'website.com/module1/module2/whatever-this-is?x=1');
  assert.ok(R.matches(r, PAGE));
  assert.ok(!R.matches(r, 'https://website.com/module1/module2/whatever-this-is'));
});

test('legacy condition types keep their behaviour', () => {
  assert.ok(R.matches(rule('startsWith', 'https://www.website.com/module1'), PAGE));
  assert.ok(R.matches(rule('contains', 'WEBSITE.com'), PAGE));
  assert.ok(R.matches(rule('endsWith', '#top'), PAGE));
  assert.ok(R.matches(rule('notContains', 'github'), PAGE));
  assert.ok(R.matches(rule('exact', PAGE.toUpperCase()), PAGE));
  assert.ok(!R.matches(rule('unknown', 'x'), PAGE));
});

test('the most specific rule wins, whatever the order', () => {
  const site = rule('urlPrefix', 'website.com');
  const m1 = rule('urlPrefix', 'website.com/module1');
  const m2 = rule('urlPrefix', 'website.com/module1/module2');
  const page = rule('urlExact', 'website.com/module1/module2/whatever-this-is?x=1');
  const url = PAGE;
  for (const list of [[site, m1, m2, page], [page, m2, m1, site], [m1, site, page, m2]]) {
    assert.equal(R.pickRule([], list, url).rule, page);
  }
  assert.equal(R.pickRule([], [site, m1, m2], url).rule, m2);
  assert.equal(R.pickRule([], [site, m1], url).rule, m1);
  assert.equal(R.pickRule([], [m2], 'https://website.com/module1/other'), null);
});

test('an exact rule beats a whole-site rule saved later', () => {
  const exact = rule('exact', PAGE);
  const wholeSite = rule('contains', 'website.com');
  assert.equal(R.pickRule([], [wholeSite, exact], PAGE).rule, exact);
});

test('temporary rules: a tie goes to the temporary rule, a rule for the whole tab beats all', () => {
  const saved = rule('urlPrefix', 'website.com/module1');
  const temp = rule('urlPrefix', 'website.com/module1');
  assert.deepEqual(R.pickRule([temp], [saved], PAGE), { rule: temp, temporary: true });

  const exactSaved = rule('urlExact', 'website.com/module1/module2/whatever-this-is?x=1');
  const wholeTab = rule(R.TAB, '');
  assert.equal(R.pickRule([wholeTab], [exactSaved], PAGE).rule, wholeTab);

  // a "tab" rule is only honoured as a temporary rule
  assert.equal(R.pickRule([], [wholeTab], PAGE), null);
});

test('tempRulesOf upgrades the single rule older versions stored', () => {
  assert.deepEqual(R.tempRulesOf(null), []);
  const legacy = { actionTitle: 'x', actionIconType: 'emoji', actionIconValue: 'y' };
  const [upgraded] = R.tempRulesOf(legacy);
  assert.equal(upgraded.conditionType, R.TAB);
  assert.equal(upgraded.actionTitle, 'x');
  assert.equal(R.tempRulesOf([rule('urlPrefix', 'a.com')]).length, 1);
});

test('toAddressScope and scopeKey describe rules the customize window can edit', () => {
  assert.deepEqual(R.toAddressScope(rule('exact', 'https://www.a.com/x')), { mode: 'exact', address: 'a.com/x' });
  assert.deepEqual(R.toAddressScope(rule('contains', 'a.com')), { mode: 'below', address: 'a.com' });
  assert.equal(R.toAddressScope(rule('contains', 'foo')), null);
  assert.equal(R.toAddressScope(rule('endsWith', '.pdf')), null);
  // a legacy exact rule and the new one for the same page replace each other
  assert.equal(R.scopeKey(rule('exact', 'https://a.com/x')), R.scopeKey(rule('urlExact', 'A.com/x/')));
  assert.notEqual(R.scopeKey(rule('urlExact', 'a.com/x')), R.scopeKey(rule('urlPrefix', 'a.com/x')));
});

test('addressLevels lists every level of an address', () => {
  assert.deepEqual(R.addressLevels('https://www.website.com/module1/module2?x=1#top'), [
    { value: 'website.com', label: 'website.com' },
    { value: 'website.com/module1', label: '/module1' },
    { value: 'website.com/module1/module2', label: '/module2' },
    { value: 'website.com/module1/module2?x=1', label: '?x=1' }
  ]);
  assert.deepEqual(R.addressLevels('https://site.com/').map((l) => l.value), ['site.com']);
  assert.deepEqual(R.addressLevels(''), []);
});

test('ruleFromScope maps the window modes to condition types', () => {
  assert.deepEqual(R.ruleFromScope('below', 'https://www.A.com/b/'), { conditionType: 'urlPrefix', conditionValue: 'a.com/b' });
  assert.deepEqual(R.ruleFromScope('exact', 'a.com/b'), { conditionType: 'urlExact', conditionValue: 'a.com/b' });
});
