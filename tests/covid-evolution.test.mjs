import test from 'node:test';
import assert from 'node:assert/strict';
import {engine,play} from '../scripts/covid-playthrough.mjs';
const G=engine();
test('40 COVID choices form acyclic, ordered prerequisites across three expanded trees',()=>{
 const nodes=G.CovidGame.nodes;assert.equal(nodes.length,40);assert.equal(new Set(nodes.map(n=>n.id)).size,40);
 assert.deepEqual(['tra','sym','abi'].map(cat=>nodes.filter(n=>n.cat===cat).length),[15,14,11]);
 const visit=(id,seen=[])=>{assert(!seen.includes(id),'cycle '+id);const n=nodes.find(n=>n.id===id);assert(n);for(const req of n.req){const parent=nodes.find(n=>n.id===req);assert(parent.systemLevel<=n.systemLevel);visit(req,[...seen,id]);}};
 for(const n of nodes)visit(n.id);
 for(const path of [['mutation','spread2','spread3'],['escape','escape2','escape3'],['lethal1','lethal2','lethal3']])for(const id of path)assert(nodes.some(n=>n.covidId===id&&n.cat==='abi'));
});
test('unupgraded opening remains local and historical relaxation cannot supply an automatic beta jump',()=>{
 const s=G.newGame('covid',0,'normal'),beta=G.CovidSim.stage(s.covid).beta;assert.equal(s.inf,36);
 for(let day=1;day<=110;day++){G.tickSim(s,1);assert.equal(G.CovidSim.stage(s.covid).beta,beta);assert.equal(s.ctryCount,1);if(day===30)assert(s.inf<150);if(day===60)assert(s.inf<600);}
 assert(s.inf<10000);assert(!s.over);assert(G.CovidSim.valid(s.covid));
});
test('route gates, all mutation stages and late symptoms change future engine effects',()=>{
 const X=G.CovidEvolution,base=X.effects([]);
 assert.equal(base.air+base.sea+base.land,0);
 for(const [id,field] of [['air_routes','air'],['sea_routes','sea'],['land_routes','land']])assert.equal(X.effects([id])[field],1);
 assert(X.effects(['spread2','spread3']).beta>X.effects(['spread2']).beta);
 assert(X.effects(['escape2','escape3']).clinicalProtection<X.effects(['escape2']).clinicalProtection);
 assert(X.effects(['escape2','escape3']).infectionProtection<X.effects(['escape2']).infectionProtection);
 assert(X.effects(['lethal3']).risk[2]>X.effects(['lethal2']).risk[2]);
 assert(X.effects(['terminal']).risk[2]>X.effects(['shock']).risk[2]);
});
test('v6 saves preserve cases, population, DNA and old evolutions while adding the new tree',()=>{
 const s=G.newGame('covid',0,'normal');G.buyNode(s,'cv_pre');G.tickSim(s,1);
 const raw=JSON.parse(G.CovidGame.serialize(s));raw.state.covid.version=6;delete raw.state.covid.gameplay;delete raw.state.covid.evolutionResearch;
 const restored=G.CovidGame.restore(JSON.stringify(raw));assert.equal(restored.covid.version,8);assert.equal(restored.inf,s.inf);assert.equal(restored.dead,s.dead);assert.equal(restored.dna,s.dna);assert(restored.owned.cv_pre);assert(G.CovidSim.valid(restored.covid));
});

test('long-running voluntary care merges equivalent cohorts without erasing patients or inventing PCR',()=>{
 const s=G.CovidSim.create(G.MAPDATA.countries,'pathogen',undefined,{chapter:'winter',openEnded:true,gameplay:true});
 s.day=G.CovidIsolation.D.end+100;const c=s.cs[s.origin],g=c.g[0];
 g.s-=2000;g.a=1000;g.m=1000;
 for(let n=0;n<100;n++)G.CovidIsolation.addCases(c,0,s.day-40,{a:1,m:1});
 const count=k=>c.isolation.cohorts.reduce((a,q)=>a+q[k],0),before=G.CovidIsolation.fields.map(count),ratio=G.CovidIsolation.forceRatio(c,G.CovidSim.stage(s),s.day);
 G.CovidIsolation.summarize(c,s.day,G.CovidSim.stage(s));
 assert(c.isolation.cohorts.length<10);G.CovidIsolation.fields.forEach((k,i)=>assert(Math.abs(count(k)-before[i])<1e-8));
 assert(Math.abs(G.CovidIsolation.forceRatio(c,G.CovidSim.stage(s),s.day)-ratio)<1e-12);assert(c.isolation.cohorts.every(q=>q.lastTest===-1&&q.streak===0));assert(G.CovidIsolation.valid(c,s.day));
});

test('normal campaign earns and spends its own DNA, resumes a save and reaches extinction through clinical flows',()=>{
 const r=play({maxDays:2600});assert(r.resumed);assert(r.win&&r.over,JSON.stringify(r.trace.at(-1)));assert(r.living<1);assert.equal(r.countries,175);assert.equal(r.owned,33);assert(r.collected>0);assert(r.purchases.every(p=>p.cost>0));assert(r.dna>=0);
});
