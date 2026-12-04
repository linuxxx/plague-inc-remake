import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../pathogen-progress.js', import.meta.url), 'utf8');
const KEY = 'plague-inc-pathogen-progress-v1';
const ORDER = ['bacteria', 'virus', 'fungus', 'parasite'];
const plain = value => JSON.parse(JSON.stringify(value));
const payload = cleared => JSON.stringify({ version: 1, cleared });
const victory = (pid = 'bacteria', overrides = {}) => ({
  pid, started: true, firstHumanCase: true, over: true, win: true, diff: 'normal', ...overrides,
});

function storage(initial = {}, faults = {}) {
  const data = new Map(Object.entries(initial));
  const reads = [], writes = [];
  return {
    data, reads, writes, faults,
    getItem(key) {
      reads.push(key);
      if (faults.read) throw new Error('Storage read blocked');
      return data.get(key) ?? null;
    },
    setItem(key, value) {
      if (faults.write) throw new Error('Storage write blocked');
      writes.push({ key, value });
      data.set(key, String(value));
    },
    removeItem(key) { data.delete(key); },
  };
}

function page({ local = storage(), session = storage(), getterFailures = [] } = {}) {
  const listeners = new Map();
  const window = {
    addEventListener(type, listener) {
      const list = listeners.get(type) || [];
      list.push(listener); listeners.set(type, list);
    },
    removeEventListener() {},
  };
  for (const [name, value] of [['localStorage', local], ['sessionStorage', session]]) {
    Object.defineProperty(window, name, {
      get() {
        if (getterFailures.includes(name)) throw new Error('Storage access blocked');
        return value;
      },
    });
  }
  vm.runInContext(source, vm.createContext({ window }), { filename: 'pathogen-progress.js' });
  return { api: window.GamePathogenProgress, local, session, window, listeners };
}

function cleared(api) { return ORDER.filter(id => api.isCleared(id)); }
function unlocked(api) { return ORDER.filter(id => api.isUnlocked(id)); }
function assertResult(result, expected) {
  const value = plain(result);
  assert.deepEqual(Object.keys(value).sort(), ['complete', 'newlyCleared', 'saved', 'storage', 'unlocked']);
  assert([null,'localStorage','sessionStorage'].includes(value.storage));
  assert.equal(typeof value.saved, 'boolean');
  for (const [key, expectedValue] of Object.entries(expected)) assert.equal(value[key], expectedValue, key);
}

test('new players can select only bacteria and legacy badges do not grant progress', () => {
  const local = storage({ 'plague-inc-challenge-medals': JSON.stringify({ wins: 99, parasite: true }) });
  const { api, session } = page({ local });
  assert.deepEqual(plain(api.order), ORDER);
  assert(Object.isFrozen(api.order));
  assert.throws(() => { api.order[0] = 'parasite'; });
  assert.throws(() => api.order.push('unknown'));
  assert.deepEqual(unlocked(api), ['bacteria']);
  assert.deepEqual(cleared(api), []);
  for (const id of [undefined, null, '', 'unknown', '__proto__', 'toString', ['bacteria']]) {
    assert.equal(api.isUnlocked(id), false);
    assert.equal(api.isCleared(id), false);
  }
  assert([...local.reads, ...session.reads].every(key => key === KEY));
});

test('winning each playable pathogen unlocks exactly its successor and completes only the full sequence', () => {
  const { api, local } = page();
  ORDER.forEach((id, index) => {
    assertResult(api.recordResult(victory(id)), {
      newlyCleared: true, unlocked: ORDER[index + 1] || null,
      complete: index === ORDER.length - 1, saved: true,
    });
    assert.deepEqual(cleared(api), ORDER.slice(0, index + 1));
    assert.deepEqual(unlocked(api), ORDER.slice(0, Math.min(ORDER.length, index + 2)));
    assert.deepEqual(JSON.parse(local.getItem(KEY)), { version: 1, cleared: ORDER.slice(0, index + 1) });
  });
});

test('every supported difficulty can earn the same first unlock', () => {
  for (const diff of ['easy', 'normal', 'hard']) {
    const { api } = page();
    assertResult(api.recordResult(victory('bacteria', { diff })), {
      newlyCleared: true, unlocked: 'virus', complete: false, saved: true,
    });
  }
});

test('locked pathogens and non-genuine end states cannot grant progress', () => {
  const invalid = [null, undefined, {}, victory('unknown'), victory('__proto__'), victory(['bacteria'])];
  for (const flag of ['started', 'firstHumanCase', 'over', 'win']) {
    for (const value of [false, undefined, null, 0, 1, 'true']) invalid.push(victory('bacteria', { [flag]: value }));
  }
  for (const state of [...invalid, victory('virus'), victory('fungus'), victory('parasite')]) {
    const { api } = page();
    assertResult(api.recordResult(state), { newlyCleared: false, unlocked: null, complete: false, saved: false });
    assert.deepEqual(cleared(api), []);
    assert.deepEqual(unlocked(api), ['bacteria']);
  }
});

test('duplicate victories never skip a pathogen or erase an earned completion', () => {
  const { api } = page();
  api.recordResult(victory());
  for (let i = 0; i < 3; i++) {
    assertResult(api.recordResult(victory()), { newlyCleared: false, unlocked: null, complete: false });
    assert.deepEqual(cleared(api), ['bacteria']);
    assert.equal(api.isUnlocked('fungus'), false);
  }
  for (const id of ORDER.slice(1)) api.recordResult(victory(id));
  assertResult(api.recordResult(victory('parasite')), { newlyCleared: false, unlocked: null, complete: true });
  assertResult(api.recordResult(victory('bacteria', { win: false })), { newlyCleared: false, unlocked: null, complete: true });
  assert.deepEqual(cleared(api), ORDER);
});

test('local progress survives a new page with a fresh session store', () => {
  const local = storage();
  const first = page({ local });
  assert.equal(first.api.recordResult(victory('bacteria')).storage, 'localStorage');
  first.api.recordResult(victory('virus'));
  const next = page({ local });
  assert.deepEqual(cleared(next.api), ['bacteria', 'virus']);
  assert.deepEqual(unlocked(next.api), ['bacteria', 'virus', 'fungus']);
});

test('invalid payloads are ignored without crashing or fabricating unlocks', () => {
  const values = ['{', 'null', '[]', 'true', '1', '{}', '{"version":2,"cleared":["bacteria"]}',
    '{"version":"1","cleared":["bacteria"]}', '{"version":1,"cleared":"bacteria"}',
    '{"version":1,"cleared":null}'];
  for (const value of values) {
    const { api } = page({ local: storage({ [KEY]: value }) });
    assert.deepEqual(cleared(api), []);
    assert.deepEqual(unlocked(api), ['bacteria']);
    assertResult(api.recordResult(victory()), { newlyCleared: true, unlocked: 'virus', saved: true });
  }
});

test('stored IDs normalize to a known contiguous prefix, regardless of order or duplicates', () => {
  const cases = [
    [[], []],
    [['virus'], []],
    [['bacteria', 'fungus', 'parasite'], ['bacteria']],
    [['virus', 'bacteria', 'bacteria', 'unknown'], ['bacteria', 'virus']],
    [['parasite', 'fungus', 'virus', 'bacteria', 'unknown'], ORDER],
    [[{}, null, 1, ['bacteria'], 'toString', '__proto__'], []],
  ];
  for (const [input, expected] of cases) {
    const { api } = page({ local: storage({ [KEY]: payload(input) }) });
    assert.deepEqual(cleared(api), expected);
  }
});

test('session storage preserves progress across refresh when local writes fail', () => {
  const local = storage({}, { write: true }), session = storage();
  const first = page({ local, session });
  assertResult(first.api.recordResult(victory()), { newlyCleared: true, unlocked: 'virus', saved: true, storage:'sessionStorage' });
  assert.deepEqual(JSON.parse(session.getItem(KEY)), { version: 1, cleared: ['bacteria'] });
  const refreshed = page({ local, session });
  assert.equal(refreshed.api.isCleared('bacteria'), true);
  assert.equal(refreshed.api.isUnlocked('virus'), true);
});

test('throwing storage getters and reads fall back without crashing', () => {
  const session = storage();
  const getterBlocked = page({ session, getterFailures: ['localStorage'] });
  assertResult(getterBlocked.api.recordResult(victory()), { newlyCleared: true, unlocked: 'virus', saved: true });
  assert.equal(page({ session, getterFailures: ['localStorage'] }).api.isCleared('bacteria'), true);
  const readBlocked = page({ local: storage({}, { read: true }), session: storage() });
  assertResult(readBlocked.api.recordResult(victory()), { newlyCleared: true, unlocked: 'virus', saved: true });
});

test('total storage failure still retains sequential progress in the current page', () => {
  for (const options of [
    { getterFailures: ['localStorage', 'sessionStorage'] },
    { local: storage({}, { read: true, write: true }), session: storage({}, { read: true, write: true }) },
    { local: null, session: null },
  ]) {
    const { api } = page(options);
    for (let i = 0; i < ORDER.length; i++) {
      assertResult(api.recordResult(victory(ORDER[i])), {
        newlyCleared: true, unlocked: ORDER[i + 1] || null, complete: i === 3, saved: false,
      });
    }
    assert.deepEqual(cleared(api), ORDER);
  }
});

test('write failures preserve loaded progress and later wins in memory', () => {
  const local = storage({ [KEY]: payload(['bacteria']) }, { write: true });
  const session = storage({}, { write: true });
  const { api } = page({ local, session });
  assertResult(api.recordResult(victory('virus')), { newlyCleared: true, unlocked: 'fungus', saved: false });
  assert.deepEqual(cleared(api), ['bacteria', 'virus']);
  assert.equal(api.isUnlocked('fungus'), true);
  assert.deepEqual(cleared(page({ local, session }).api), ['bacteria']);
});

test('stale tabs merge newer stored progress instead of overwriting it', () => {
  const local = storage();
  const first = page({ local }), second = page({ local });
  first.api.recordResult(victory('bacteria'));
  assertResult(second.api.recordResult(victory('virus')), { newlyCleared: true, unlocked: 'fungus', saved: true });
  assertResult(first.api.recordResult(victory('bacteria')), { newlyCleared: false, unlocked: null, complete: false });
  assert.deepEqual(JSON.parse(local.getItem(KEY)).cleared, ['bacteria', 'virus']);
  second.api.recordResult(victory('fungus'));
  assertResult(first.api.recordResult(victory('parasite')), { newlyCleared: true, unlocked: null, complete: true, saved: true });
  assert.deepEqual(JSON.parse(local.getItem(KEY)).cleared, ORDER);
});

test('a shorter cross-tab storage event cannot regress memory and repairs the stale save', () => {
  const local = storage();
  const first = page({ local }), second = page({ local });
  first.api.recordResult(victory('bacteria'));
  second.api.recordResult(victory('virus'));
  assert.equal(first.api.isUnlocked('fungus'), true);
  const shorter = payload(['bacteria']);
  local.setItem(KEY, shorter);
  for (const listener of first.listeners.get('storage') || []) {
    listener({ key: KEY, newValue: shorter, storageArea: local });
  }
  assert.deepEqual(cleared(first.api), ['bacteria', 'virus']);
  assert.deepEqual(JSON.parse(local.getItem(KEY)).cleared, ['bacteria', 'virus']);
});

test('retrying an in-memory victory saves it once storage becomes available without unlocking twice', () => {
  const local = storage({}, { write: true }), session = storage({}, { write: true });
  const { api } = page({ local, session });
  assertResult(api.recordResult(victory()), { newlyCleared: true, unlocked: 'virus', saved: false, storage:null });
  local.faults.write = false;
  assertResult(api.recordResult(victory()), { newlyCleared: false, unlocked: null, complete: false, saved: true });
  assert.deepEqual(JSON.parse(local.getItem(KEY)).cleared, ['bacteria']);
  assert.deepEqual(cleared(page({ local }).api), ['bacteria']);
});

test('the longer valid prefix from local and session storage wins', () => {
  const local = storage({ [KEY]: payload(['bacteria']) });
  const session = storage({ [KEY]: payload(['bacteria', 'virus']) });
  const { api } = page({ local, session });
  assert.deepEqual(cleared(api), ['bacteria', 'virus']);
  assertResult(api.recordResult(victory('fungus')), { newlyCleared: true, unlocked: 'parasite', saved: true });
  assert.deepEqual(JSON.parse(local.getItem(KEY)).cleared, ['bacteria', 'virus', 'fungus']);
});
