import test from 'node:test';
import assert from 'node:assert/strict';
import {engine} from '../scripts/covid-playthrough.mjs';

test('old active campaign save with exhausted rewards resumes earning toward an affordable choice',()=>{
  const G=engine();
  const s=G.newGame('covid',0,'normal');
  // Legacy save after the research reward is exhausted. Omit the new counters.
  s.covid.day=s.covid.startDay+100;
  s.covid.evolutionResearch=160;
  s.covid.earned=1000;
  s.dna=0;s.dnaBubbleReserve=0;
  const restored=G.CovidGame.restore(G.CovidGame.serialize(s));
  assert.equal(restored.covidEndgame,undefined);
  G.tickSim(restored,6);
  assert.equal(restored.dna,0);
  const next=G.CovidGame.restore(G.CovidGame.serialize(restored));
  G.tickSim(next,.5);
  assert.equal(next.dna,0);
  G.tickSim(next,.5);
  assert.equal(next.dna,1);
  for(let i=0;i<30;i++)G.tickSim(next,1);
  const available=G.CovidGame.nodes.filter(n=>G.canBuy(next,n));
  assert(available.length>0);
  const wallet=next.dna;
  G.tickSim(next,1);
  assert.equal(next.dna,wallet,'income stops once the most expensive open choice is affordable');
  assert(G.buyNode(next,available[0].id));
});
test('spending a large wallet alone cannot skip a tier on any difficulty',()=>{
  const G=engine();
  for(const diff of ['easy','normal','hard']){
    const s=G.newGame('covid',0,diff);
    s.dna=s.dnaEarned=1000;
    for(let level=1;level<5;level++){
      const req=G.nextSystemTier(s);
      s.purchasedEvolutions=req.evolutions-1;
      assert(!G.canUpgradeSystem(s));
      s.purchasedEvolutions++;
      assert(G.upgradeSystem(s));
    }
  }
});

test('fractional tail resolves as a loss only after consecutive quiet days, including after a save',()=>{
  const G=engine();let s=G.newGame('covid',0,'normal');
  s.covid.day=s.covid.startDay+100;
  // Freeze just the daily clinical update to exercise the campaign boundary
  // with a steady half-person remainder. The full campaign test covers normal ticks.
  G.CovidSim.step=v=>{v.day++;v.active=.5;for(const c of v.cs)c.newCases=0;};
  G.tickSim(s,13);assert(!s.over);assert.equal(s.covidEndgame.quietDays,13);
  s=G.CovidGame.restore(G.CovidGame.serialize(s));G.tickSim(s,1);
  assert(s.over&&!s.win);assert.equal(s.resultTitle,'传播链消退');
});

test('a completed tree with survivors ends in stalemate only after 60 unchanged days',()=>{
  const G=engine(),s=G.newGame('covid',0,'normal');
  s.covid.day=s.covid.startDay+100;
  for(const n of G.CovidGame.nodes){s.owned[n.id]=1;s.covid.owned.push(n.covidId);}
  G.CovidSim.step=v=>{v.day++;};
  G.tickSim(s,59);assert(!s.over);
  G.tickSim(s,1);assert(s.over&&!s.win);assert.equal(s.resultTitle,'长期僵持');
});
