import {test} from 'node:test';
import assert from 'node:assert/strict';
import {engine} from '../scripts/demon-playthrough.mjs';

const g=engine(), demon=g.DemonGame;
function fixture(diff='hard'){
  const s=g.newGame('demon',0,diff);
  s.systemLevel=5;
  s.dna=300;
  s.demon.earned=1e6;
  buy(s,'Pain');
  return s;
}
function buy(s,name){return g.buyNode(s,demon.byName(name).id);}
function advanceToFirstWard(s){
  for(const c of s.cs){c.dead=c.pop*.48;c.inf=c.pop*.01;}
  g.tickSim(s,1);
}
test('a hard pact commits only on purchase and excludes other pacts and their endings',()=>{
  let s=fixture();
  assert.equal(buy(s,'Suicidal'),false);
  s.dna=0;
  assert.equal(buy(s,'Impalement'),false);
  assert.equal(s.demon.wards.pact,null);
  s.dna=100;
  assert.equal(buy(s,'Impalement'),true);
  const after=s.dna;
  assert.equal(buy(s,'Suffocate'),false);
  assert.equal(s.dna,after);
  assert.equal(demon.pactLock(s,demon.byName('Enemy Priority')),'sealed');
  assert.equal(buy(s,'Explosive Rage'),false);
  assert.equal(buy(s,'Suicidal'),true);
  s=demon.restore(demon.serialize(s));
  assert.equal(s.demon.wards.pact,'Impalement');
  assert.equal(buy(s,'Suffocate'),false);
});
test('neutral support stays free of seals until the player chooses a pact',()=>{
  const s=fixture();
  assert.equal(buy(s,'Despair'),true);
  advanceToFirstWard(s);
  assert.equal(s.demon.wards.due,null);
  assert.equal(buy(s,'Impalement'),true);
  s.dna=0;
  g.tickSim(s,1);
  assert.equal(s.demon.wards.due,s.day+8);
  assert.match(demon.wardStatus(s),/还剩 8 天/);
  const saved=demon.serialize(s);
  let broke=demon.restore(saved);
  for(let i=0;i<8;i++)g.tickSim(broke,1);
  assert.equal(broke.resultTitle,'恶魔被封印');
  assert.equal(broke.win,false);
  const funded=demon.restore(saved);
  const cost=demon.wardCost(funded,'Impalement',0);
  funded.dna=cost;
  g.tickSim(funded,1);
  assert.equal(funded.dna,0);
  assert.equal(funded.demon.wards.cleared,1);
  assert.equal(funded.demon.wards.due,null);
});
test('碎心 covers one seal only, including after a save and resume',()=>{
  let s=fixture();
  for(const name of ['Suffocate','Despair','Heart Break'])assert.equal(buy(s,name),true);
  assert.equal(demon.wardCost(s,'Suffocate',0),0);
  assert.ok(demon.wardCost(s,'Suffocate',1)>0);
  s.dna=0;
  advanceToFirstWard(s);
  s=demon.restore(demon.serialize(s));
  assert.equal(s.demon.wards.waived,true);
  assert.ok(demon.wardCost(s,'Suffocate',1)>0);
});
test('research preserves its clock and hatred choices apply different discounts',()=>{
  const s=fixture();
  const original=demon.researchRate(s);
  const price=demon.wardCost(s,'Enemy Priority',1);
  const armPrice=demon.wardCost(s,'Bladed Arm',1);
  s.owned[demon.byName('Selective Amnesia').id]=1;
  assert.equal(demon.wardCost(s,'Enemy Priority',1),price-4);
  s.owned[demon.byName('Malicious Cunning').id]=1;
  assert.equal(demon.wardCost(s,'Bladed Arm',1),armPrice-6);
  const plain=fixture();
  delete plain.demon.wards;
  assert.equal(original,demon.researchRate(plain));
});
test('legacy hard saves and lower difficulties retain both purchases',()=>{
  for(const diff of ['easy','normal','hard']){
    const s=fixture(diff);
    if(diff==='hard')delete s.demon.wards;
    const restored=demon.restore(demon.serialize(s));
    assert.equal(buy(restored,'Suffocate'),true);
    assert.equal(buy(restored,'Impalement'),true);
    assert.equal(demon.wardStatus(restored),'');
  }
});
test('an already extinct world cannot lose to an unpaid seal',()=>{
  const s=fixture();
  assert.equal(buy(s,'Impalement'),true);
  s.dna=0;
  s.demon.wards.due=s.day+1;
  for(const c of s.cs){c.inf=0;c.dead=c.pop;}
  g.tickSim(s,1);
  assert.equal(s.win,true);
  assert.equal(s.over,true);
});
test('the appropriate finisher reduces only the last seal and the discount survives a reload',()=>{
  const s=fixture();
  buy(s,'Impalement');
  const first=demon.wardCost(s,'Impalement',0),last=demon.wardCost(s,'Impalement',2);
  assert.equal(buy(s,'Suicidal'),true);
  const restored=demon.restore(demon.serialize(s));
  assert.equal(demon.wardCost(restored,'Impalement',0),first);
  assert.equal(demon.wardCost(restored,'Impalement',2),last-22);
});
test('restoring cannot grant a competing pact or replace the encounter layout',()=>{
  const s=fixture();
  buy(s,'Impalement');
  const raw=demon.serialize(s);
  for(const change of [
    state=>{state.owned[demon.byName('Suffocate').id]=1;},
    state=>{state.demon.wards.strength[1]=100;},
    state=>{state.demon.wards.pact=null;}
  ]){
    const saved=JSON.parse(raw);
    change(saved.state);
    assert.throws(()=>demon.restore(JSON.stringify(saved)),/圣印/);
  }
});
