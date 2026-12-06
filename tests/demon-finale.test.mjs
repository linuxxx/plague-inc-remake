import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {engine} from '../scripts/demon-playthrough.mjs';

const api=engine();
vm.runInContext(readFileSync(new URL('../demon-ui.js',import.meta.url),'utf8'),api);
test('the ending follows the last completed owned route and supports saves without a purchase log', () => {
  const s=api.newGame('demon',0,'normal');
  assert.equal(api.DemonUI.finale(s),null);
  const fear=api.DemonGame.byName('Mindless Terror').id;
  const pain=api.DemonGame.byName('Suicidal').id;
  s.owned[fear]=1;
  assert.equal(api.DemonUI.finale(s).route,'恐惧');
  s.owned[pain]=1;
  assert.equal(api.DemonUI.finale(s),null);
  s.evolutionPurchases=[{id:fear},{id:pain}];
  assert.equal(api.DemonUI.finale(s).route,'痛苦');
  delete s.owned[pain];
  assert.equal(api.DemonUI.finale(s).route,'恐惧');
});
