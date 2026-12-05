// Example: node scripts/balance-sim.mjs demon normal 401 24 3000
// Arguments are preset, difficulty, first seed, run count, day limit and verify/scan.
// Run in a separate process so the seeded map RNG cannot leak into other games.
import {readFileSync, mkdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {runInThisContext} from 'node:vm';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const [mode, difficulty, first = '1', count = '1', horizon = '2400', replay = 'verify'] = process.argv.slice(2);
const targets = {easy:80, normal:55, hard:30};
const origins = ['中国', '巴西', '日本', '格陵兰'];
const read = name => readFileSync(new URL('../' + name + '.js', import.meta.url), 'utf8');
globalThis.window = globalThis;
for (const name of ['strategy', 'map-data', 'game-research', 'demon-data', 'demon-locale', 'demon-game',
  'game-evolution-feedback', 'covid-evidence', 'covid-vaccination-data', 'covid-evolution', 'covid-calibration',
  'covid-china-data', 'covid-china-fit', 'covid-policy-fit', 'covid-china-wave', 'covid-isolation', 'covid-sim', 'covid-game']) {
  runInThisContext(read(name), {filename:name + '.js'});
}
runInThisContext(read('game').split('//<SIM>')[1].split('//</SIM>')[0], {filename:'game.js'});
assert(['verify','scan'].includes(replay));
assert(Object.hasOwn(PATHOGENS, mode) && Object.hasOwn(targets, difficulty));
for (const value of [first, count, horizon]) assert(Number.isSafeInteger(+value) && +value > 0);

// Snapshot queries repeat for every map region. Cache this pure lookup while
// the player's inventory is unchanged. BALANCE_NATIVE=1 checks engine parity.
const inventoryCounts = new WeakMap();
const countInEngine = GameResearch.count;
if (!process.env.BALANCE_NATIVE) {
  GameResearch.count = function(state, category) {
    const cache = inventoryCounts.get(state.owned);
    if (!cache) return countInEngine(state, category);
    if (!cache.has(category)) cache.set(category, countInEngine(state, category));
    return cache.get(category);
  };
}
function observeInventory(state) {
  if (process.env.BALANCE_NATIVE) return;
  const cache = new Map();
  state.owned = new Proxy(state.owned, {
    set(object, key, value) { cache.clear(); object[key] = value; return true; },
    deleteProperty(object, key) { cache.clear(); return Reflect.deleteProperty(object, key); }
  });
  inventoryCounts.set(state.owned, cache);
}
function random(seed) {
  // Hash neighbouring seed IDs before the first draw.
  seed = createHash('sha256').update(String(seed)).digest().readUInt32LE();
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
function campaign(seed, recorded) {
  Math.random = random(seed);
  const pick = random(seed ^ 0x5f3759df);
  const origin = origins[(seed - 1) % origins.length];
  const state = newGame(mode, undefined, difficulty);
  if (mode === 'covid') {
    state.covidChapter = process.env.BALANCE_CHAPTER || 'winter';
    assert(['winter','chronicle'].includes(state.covidChapter));
  } else if (mode !== 'demon') {
    state.originType = process.env.BALANCE_OPENING || 'human';
    assert(['human','animal'].includes(state.originType));
  }
  if (process.env.TRIAL_POINTS && !['demon', 'covid'].includes(mode)) {
    state.dna = Number(process.env.TRIAL_POINTS);
  }
  startOne(state, MAPDATA.countries.findIndex(c => c.n === origin));
  if (process.env.TRIAL_PRESSURE) {
    state.rules = {...state.rules, cureMul:state.rules.cureMul * Number(process.env.TRIAL_PRESSURE)};
  }
  if (mode === 'covid' && process.env.TRIAL_WALLET) {
    state.dna = Number(process.env.TRIAL_WALLET);
    state.dnaEarned = 0;
    state.covid.points = state.dna;
  }
  observeInventory(state);
  const catalog = NODES.filter(n => scenarioNode(state, n));
  const tiers = [], actions = [];
  const opening = state.dna;
  let cursor = 0;
  function apply(action) {
    const [day, type, arg, value] = action;
    assert.equal(day, state.day);
    if (type === 'tier') assert(upgradeSystem(state));
    if (type === 'buy') assert(buyNode(state, arg));
    if (type === 'pop') assert(popBubble(state, {t:'dna', ci:arg, v:value}));
    actions.push(action);
  }
  function act(type, choose) {
    if (!recorded) {
      const args = choose();
      if (args) apply([state.day, type, ...args]);
    } else {
      const next = recorded[cursor];
      if (next && next[0] === state.day && next[1] === type) {
        apply(next);
        cursor++;
      }
    }
  }
  let openingChoices = 0, day30 = null;
  const step = mode === 'covid' || mode === 'demon' ? 1 : .5;
  while (!state.over && state.day < +horizon) {
    if (Number.isInteger(state.day)) {
      const level = state.systemLevel;
      act('tier', () => canUpgradeSystem(state) ? [] : null);
      if (level !== state.systemLevel) tiers.push(state.day);
      const choices = catalog.filter(n => canBuy(state, n));
      if (state.day === 0) openingChoices = choices.length;
      // A fixed budget-conscious player chooses among the three cheapest
      // available purchases, with no access to hidden state or future outcomes.
      act('buy', () => {
        if (!choices.length) return null;
        choices.sort((a,b) => nodeCost(state,a) - nodeCost(state,b));
        return [choices[Math.floor(pick() * Math.min(3, choices.length))].id];
      });
    }
    tickSim(state, step);
    const due = advanceBubbleSchedule(state, step);
    for (let i = 0; i < due.dna; i++) {
      const candidates = bubbleCandidates(state);
      if (!candidates.length) continue;
      const region = candidates[Math.floor(Math.pow(Math.random(), 1.6) * candidates.length)];
      const value = reserveDnaBubble(state, Math.random() < .25 ? 2 : 1);
      if (value) {
        const before = actions.length;
        act('pop', () => pick() < .8 ? [region.i, value] : null);
        if (actions.length > before) assert.deepEqual(actions.at(-1).slice(2), [region.i, value]);
      }
    }
    state.routeEvents.length = state.localTransmissionEvents.length = state.flash.length = 0;
    if (state.day === 30) day30 = state.purchasedEvolutions;
  }
  if (recorded) assert.equal(cursor, recorded.length);
  const result = {mode, difficulty, seed, chapter:state.covidChapter || null, source:state.originType, clock:state.rules.cureMul, tickDays:step, origin:state.cs[state.motherCountry].n,
    target:targets[difficulty], horizon:+horizon, opening, openingChoices, day30, tiers, day:state.day,
    status:state.over ? (state.win ? 'win' : 'loss') : 'unfinished', wallet:state.dna,
    research:state.cure, purchases:state.purchasedEvolutions, events:actions.length,
    trace:createHash('sha256').update(JSON.stringify(actions)).digest('hex'),
    stateHash:createHash('sha256').update(JSON.stringify(state)).digest('hex')};
  return {result, actions};
}
for (let seed = +first; seed < +first + +count; seed++) {
  const {result, actions} = campaign(seed);
  if (replay === 'verify') assert.deepEqual(campaign(seed, actions).result, result);
  const output = {...result, replayed:replay === 'verify'};
  if (process.env.BALANCE_ACTIONS_DIR) {
    mkdirSync(process.env.BALANCE_ACTIONS_DIR, {recursive:true});
    writeFileSync(join(process.env.BALANCE_ACTIONS_DIR, [mode,difficulty,seed].join('-') + '.json'),
      JSON.stringify({run:output, actions}));
  }
  console.log(JSON.stringify(output));
}
