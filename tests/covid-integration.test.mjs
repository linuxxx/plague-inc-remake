import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const context=vm.createContext({console});context.window=context;
for(const f of ['game-research','map-data','covid-evidence','covid-vaccination-data','covid-evolution','covid-calibration','covid-china-data','covid-china-fit','covid-policy-fit','covid-china-wave','covid-isolation','covid-sim','covid-game'])vm.runInContext(read(f+'.js'),context);
vm.runInContext(read('game.js').match(/\/\/<SIM>([\s\S]*?)\/\/<\/SIM>/)[1],context);
const G=context,plain=x=>JSON.parse(JSON.stringify(x));
const create=()=>G.newGame('covid',0,'normal');
function run(s,n){for(let i=0;i<n;i++)G.tickSim(s,1);return s;}
function close(a,b){assert(Math.abs(a-b)<Math.max(1e-6,Math.abs(b)*1e-10),`${a} vs ${b}`);}

test('original tickSim runs the player scenario through the same clinical engine without a second clock',()=>{
 const s=create(),reference=G.CovidSim.create(G.MAPDATA.countries,'pathogen',undefined,{chapter:'winter',gameplay:true,openEnded:true});
 assert(s.started&&s.firstHumanCase);assert.equal(s.pid,'covid');assert.equal(s.motherCountry,reference.origin);
 for(let day=0;day<107;day++){G.tickSim(s,.25);G.tickSim(s,.75);G.CovidSim.step(reference);
  close(s.inf,reference.active);close(s.dead,reference.dead);close(s.uniqueInfected,reference.first);
  assert.deepEqual(plain(s.covid.chinaHistory.at(-1)),plain(reference.chinaHistory.at(-1)));
  for(const c of s.cs){const q=s.covid.cs[c.i];close(c.inf,q.active);close(c.dead,q.dead);assert(c.inf+c.recovered+c.dead<=c.pop+1e-5);}
 }
 assert.equal(s.day,107);assert(!s.over);assert(s.covid.openEnded);
 assert(G.CovidSim.valid(s.covid));assert(!G.CovidGame.restore(G.CovidGame.serialize(s)).over);
});
test('same DNA wallet, original mother requirements and COVID evolution affect future infections',()=>{
 const base=create(),evolved=create();
 assert.equal(G.buyNode(evolved,'air1'),false,'classic fictional routes are unavailable in COVID');
 const node=G.NODES.find(n=>n.id==='cv_pre'),cost=G.nodeCost(evolved,node),before=evolved.dna;
 assert(G.buyNode(evolved,node.id));assert.equal(evolved.dna,before-cost);assert(evolved.covid.owned.includes('pre'));
 assert.equal(G.buyNode(evolved,node.id),false);assert(G.canUpgradeSystem(evolved));assert(G.upgradeSystem(evolved));
 const instant=evolved.inf;assert.equal(instant,base.inf);
 run(base,20);run(evolved,20);assert(evolved.inf>base.inf);assert(evolved.covid.chinaHistory.at(-1).infections>base.covid.chinaHistory.at(-1).infections);
 assert.equal(evolved.covid.points,evolved.dna);
});
test('original symptom purchase and devolution drive the calibrated admission tracers',()=>{
 const base=create(),evolved=create();evolved.dna=1000;evolved.systemLevel=5;
 assert(!G.buyNode(evolved,'cv_lung'));assert(G.buyNode(evolved,'cv_fever'));assert(G.buyNode(evolved,'cv_lung'));
 assert(!G.canDevolve(evolved,'cv_fever'));run(base,45);run(evolved,45);
 assert(evolved.covid.chinaHistory.at(-1).hospital>base.covid.chinaHistory.at(-1).hospital);
 const hospitalized=G.storyHospitalized(evolved);assert(G.devolveNode(evolved,'cv_lung'));assert(!evolved.covid.owned.includes('lung'));
 assert.equal(G.storyHospitalized(evolved),hospitalized,'devolving never deletes existing patients');
});
test('red bubbles enter next-day clinical exposure, gold bubbles use original DNA',()=>{
 const s=run(create(),10),c=s.cs[s.motherCountry];c.responseLevel=0;const count=s.inf,dna=s.dna;
 assert(G.popBubble(s,{t:'dna',v:2,ci:s.motherCountry}));assert.equal(s.dna,dna+2);
 assert(G.popBubble(s,{t:'bio',ci:s.motherCountry}));assert.equal(s.inf,count);
 assert(s.covid.cs[s.motherCountry].gameExposurePressure>0);
 const ref=G.CovidGame.restore(G.CovidGame.serialize(s));ref.covid.cs[s.motherCountry].gameExposurePressure=0;
 G.tickSim(s,1);G.tickSim(ref,1);assert(s.inf>ref.inf);assert.equal(s.covid.cs[s.motherCountry].gameExposurePressure,0);
 assert(G.CovidSim.valid(s.covid));
});
test('integrated save resumes admission age queues, fractional day, DNA and evolutions together',()=>{
 const s=run(create(),65);G.tickSim(s,.4);s.dna+=100;s.systemLevel=3;G.buyNode(s,'cv_pre');
 const restored=G.CovidGame.restore(G.CovidGame.serialize(s));
 assert.equal(restored.covidRemainder,.4);assert.equal(restored.dna,s.dna);assert.deepEqual(plain(restored.owned),plain(s.owned));
 G.tickSim(s,.6);G.tickSim(restored,.6);run(s,9);run(restored,9);
 assert.deepEqual(plain(restored.covid.chinaHistory),plain(s.covid.chinaHistory));close(s.inf,restored.inf);close(s.dna,restored.dna);
 const bad=JSON.parse(G.CovidGame.serialize(s));bad.state.covid.cs[s.motherCountry].g[0].wardCohorts=[1000];
 assert.throws(()=>G.CovidGame.restore(JSON.stringify(bad)));
});
test('classic presets keep their original engine and do not inherit COVID nodes or state',()=>{
 const s=G.newGame('bacteria',0,'easy');s.dna=100;
 assert(!s.covid);assert(G.buyNode(s,'air1'));assert(!G.buyNode(s,'cv_pre'));
 G.tickSim(s,1);assert.equal(s.day,1);assert(!s.covid);
 const html=read('index.html'),ui=read('covid-ui.js');
 assert(!html.includes('id="covidRoot"'));assert(!ui.includes('requestAnimationFrame'));
 assert(!ui.includes("$('app').hidden=true"));assert(html.includes('id="covidData"'));
});

test('COVID evolution tracking continues past eight days for transmission and abilities until scenario ends',()=>{
 const s=create();s.dna=100;assert(G.buyNode(s,'cv_pre'));assert(G.buyNode(s,'cv_persistence'));
 assert.equal(s.evolutionObservations.length,2);
 for(let i=0;i<20;i++){G.tickSim(s,1);G.closeEvolutionObservations(s);}
 assert(s.evolutionObservations.every(o=>!o.after&&!o.end),'no forced day-eight closure');
 assert(!s.news.some(n=>n.includes('8天观察')));
 const saved=G.CovidGame.restore(G.CovidGame.serialize(s));
 run(saved,87);assert(!saved.over);saved.over=true;G.closeEvolutionObservations(saved);
 assert(saved.evolutionObservations.every(o=>o.end===107&&o.after));
 assert(saved.news.some(n=>n.includes('107天进化后记录')));
});

test('dated isolation rules distinguish contacts, mild cases and post-January self care',()=>{
 const rule=d=>G.CovidSim.isolationPolicy(G.CovidSim.dayOf(d));
 assert.equal(rule('2022-10-22').mode,'central');assert(rule('2022-10-22').contactRule.includes('7天集中'));
 assert(rule('2022-11-11').contactRule.includes('5天集中'));
 assert.equal(rule('2022-12-07').mode,'home');assert(rule('2022-12-07').caseRule.includes('第6、7天'));
 assert(rule('2022-12-07').contactRule.includes('5天居家'));
 assert.equal(rule('2023-01-08').mode,'selfCare');
 const s=run(create(),78);assert.equal(s.covid.cs[s.motherCountry].isolationMode,'selfCare');
 assert(s.covid.chinaHistory.at(-1).hospital>0,'policy change does not discharge existing patients');
});
test('classic spontaneous mutations cannot pick scenario-only nodes',()=>{
 const s=G.newGame('bacteria',0,'easy');s.mods.mut=100;s.systemLevel=5;
 for(const n of G.NODES.filter(n=>!n.scenario&&n.cat==='sym'))s.owned[n.id]=1;
 G.tickSim(s,.01);assert(!Object.keys(s.owned).some(id=>id.startsWith('cv_')));
});


test('mutation is a purchasable ability with prerequisites and real future effects',()=>{
 const base=create(),changed=create();changed.dna=100;assert(!G.buyNode(changed,'cv_mutation'));changed.systemLevel=3;
 assert(G.buyNode(changed,'cv_mutation'));assert.equal(G.NODES.find(n=>n.id==='cv_mutation').cat,'abi');assert.equal(changed.inf,base.inf);
 run(base,20);run(changed,20);assert(changed.covid.cs[changed.motherCountry].total>base.covid.cs[base.motherCountry].total);
 assert(G.CovidGame.restore(G.CovidGame.serialize(changed)).covid.owned.includes('mutation'));
});
test('historical boundary continues; only human extinction wins, infection extinction loses',()=>{
 const s=run(create(),108);assert(!s.over);assert.equal(s.day,108);assert(G.CovidSim.valid(s.covid));
 s.dead=s.totalPop*.95;G.CovidGame.checkEnd(s);assert(!s.over,'95% mortality is not human extinction');
 s.dead=s.totalPop;G.CovidGame.checkEnd(s);assert(s.over&&s.win);assert.equal(s.resultKind,'win');
 const lost=create();lost.inf=0;lost.day=1;G.CovidGame.checkEnd(lost);assert(lost.over&&!lost.win);assert.equal(lost.resultKind,'loss');
});
test('old historical-window endings resume with original DNA and evolution progress',()=>{
 const s=run(create(),107);s.over=true;s.resultKind='scenario';s.covid.phase='ended';const dna=s.dna;
 const restored=G.CovidGame.restore(G.CovidGame.serialize(s));assert(!restored.over);assert.equal(restored.dna,dna);assert.equal(restored.covid.phase,'playing');
 G.tickSim(restored,1);assert.equal(restored.day,108);assert(!restored.over);
});

test('v5 integrated saves migrate all regions, preserve DNA, and do not invent old PCR samples',()=>{
 const s=run(create(),107),saved=JSON.parse(G.CovidGame.serialize(s));saved.state.covid.version=5;saved.state.over=true;saved.state.resultKind='scenario';saved.state.covid.phase='ended';
 for(const c of saved.state.covid.cs){delete c.isolation;for(const g of c.g){assert(g.hIsolation<1e-9);delete g.hIsolation;}}
 const restored=G.CovidGame.restore(JSON.stringify(saved));assert.equal(restored.dna,s.dna);assert.equal(restored.covid.version,8);assert(restored.covid.waveChanged);assert(!restored.over);
 assert.equal(restored.covid.cs[restored.motherCountry].isolation.cohorts.length,0);G.tickSim(restored,1);assert(G.CovidSim.valid(restored.covid));
});
test('continued scenario keeps population, hospital queues and save size valid after the reference window',()=>{
 const s=create();for(let n=0;n<500&&!s.over;n++){G.tickSim(s,1);if(n%50===0)assert(G.CovidSim.valid(s.covid));}
 assert(s.day>107);assert(G.CovidSim.valid(s.covid));assert(G.CovidGame.serialize(s).length<3500000);assert(G.CovidGame.restore(G.CovidGame.serialize(s)));
});
