import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

function engine() {
  const g = vm.createContext({});
  g.window = g;
  const read = name => readFileSync(new URL('../' + name + '.js', import.meta.url), 'utf8');
  for (const name of ['map-data', 'game-research', 'demon-data', 'demon-locale', 'demon-game',
    'covid-evidence', 'covid-vaccination-data', 'covid-evolution', 'covid-calibration',
    'covid-china-data', 'covid-china-fit', 'covid-policy-fit', 'covid-china-wave',
    'covid-isolation', 'covid-sim', 'covid-game']) vm.runInContext(read(name), g);
  vm.runInContext(read('game').split('//<SIM>')[1].split('//</SIM>')[0], g);
  return g;
}
test('every selectable preset starts with its budget and at least one legal purchase', () => {
  const g = engine();
  assert.deepEqual(Object.keys(g.CAMPAIGN_BALANCE).sort(), Object.keys(g.PATHOGENS).sort());
  for (const mode of Object.keys(g.PATHOGENS)) {
    for (const difficulty of Object.keys(g.DIFFICULTIES)) {
      const state = g.newGame(mode, 0, difficulty);
      assert.equal(state.dna, g.campaignRules(mode,difficulty).openingDna);
      assert(g.NODES.some(node => g.canBuy(state,node)));
      assert.equal(g.canUpgradeSystem(state), false);
      if (mode === 'covid') assert.equal(state.dnaEarned, 0);
    }
  }
});
test('continuing a new or legacy scenario keeps its original opponent clock and wallet', () => {
  const g = engine();
  for (const [mode, adapter] of [['covid', g.CovidGame], ['demon', g.DemonGame]]) {
    for (const difficulty of Object.keys(g.DIFFICULTIES)) {
      const state = g.newGame(mode, 0, difficulty);
      state.dna = 3;
      const saved = JSON.parse(adapter.serialize(state));
      const restored = adapter.restore(JSON.stringify(saved));
      assert.equal(restored.rules.cureMul, state.rules.cureMul);
      assert.equal(restored.dna, 3);
      delete saved.state.balanceVersion;
      assert.equal(adapter.restore(JSON.stringify(saved)).rules.cureMul, g.DIFFICULTIES[difficulty].cureMul);
    }
  }
});

test('both chapters keep the chosen clock after saving and continuing', () => {
  const g = engine();
  for (const chapter of ['winter','chronicle']) {
    const state = g.newGame('covid', undefined, 'normal');
    state.covidChapter = chapter;
    g.startOne(state, 0);
    const expected = g.campaignRules('covid','normal',chapter).cureMul;
    assert.equal(state.rules.cureMul, expected);
    assert.equal(g.CovidGame.restore(g.CovidGame.serialize(state)).rules.cureMul, expected);
  }
});

test('version-one saves resume with their original clock after the three difficulty changes', () => {
  const g = engine();
  for (const [mode, diff, oldClock] of [['covid','normal',2.15], ['demon','easy',214], ['demon','normal',3.3]]) {
    const state = g.newGame(mode, undefined, diff);
    if (mode === 'covid') state.covidChapter = 'chronicle';
    g.startOne(state, 0);
    const adapter = mode === 'covid' ? g.CovidGame : g.DemonGame;
    const old = JSON.parse(adapter.serialize(state));
    old.state.balanceVersion = 1;
    const restored = adapter.restore(JSON.stringify(old));
    assert.equal(restored.rules.cureMul, g.DIFFICULTIES[diff].cureMul * oldClock);
    assert(state.rules.cureMul > restored.rules.cureMul);
    assert.equal(adapter.restore(adapter.serialize(restored)).rules.cureMul, restored.rules.cureMul);
  }
});
