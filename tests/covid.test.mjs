import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const context={window:{}};vm.createContext(context);
for(const file of ['map-data.js','covid-evidence.js','covid-vaccination-data.js','covid-evolution.js','covid-calibration.js','covid-isolation.js','covid-sim.js'])vm.runInContext(readFileSync(new URL('../'+file,import.meta.url),'utf8'),context);
const cal=context.window.CovidCalibration;
const sim=context.window.CovidSim,map=context.window.MAPDATA.countries;
const clone=x=>JSON.parse(JSON.stringify(x));
const run=(s,n)=>{for(let i=0;i<n;i++)sim.step(s);return s;};
const one=[{n:'中国',pop:1000000,hc:.7,air:0,sea:0,nb:[]}];
const seed=(s,key,n)=>{const g=s.cs[0].g[0];g.s-=n;g[key]+=n;};

test('full world playthrough conserves population and ends at the actual date boundary',()=>{
  const s=sim.create(map);
  for(let day=1;day<=sim.END;day++){sim.step(s);assert(sim.valid(s),'invalid day '+day);}
  assert.equal(sim.dateOf(s.day),'2023-01-08');assert.equal(s.phase,'ended');
  assert(s.cs.every(c=>c.g.every(g=>g.v2<=g.v1+1e-5&&g.v1<=g.pop*.95+1e-5)));
  const before=JSON.stringify(s);sim.step(s);assert.equal(JSON.stringify(s),before);
  assert.equal(s.events.length,sim.milestones.length);
  assert(JSON.stringify(s).length<3500000,'save must fit common localStorage quota');
  assert(s.total>s.first&&s.dead>0&&s.cs.some(c=>c.schoolDays>0));
  assert(s.cs.find(c=>c.name==='格陵兰').total>0,'island can receive imported cases');
});

test('save/resume preserves deterministic continuation; broken saves rejected',()=>{
  const s=run(sim.create(one),470),restored=clone(s);assert(sim.valid(restored));
  run(s,80);run(restored,80);assert.deepEqual(clone(s),clone(restored));
  for(const value of [null,{}, {...s,version:999},{...s,day:-1},{...s,budget:NaN},{...s,cs:[null]}])assert.equal(sim.valid(value),false);
  const bad=clone(s);bad.cs[0].g[0].s=-1;assert.equal(sim.valid(bad),false);
});

test('strategies enforce cost, prerequisite, role and no immediate infection creation',()=>{
  const s=sim.create(one),before=s.total;s.points=100;
  assert.equal(sim.buy(s,'critical'),false);assert(sim.buy(s,'fever'));assert.equal(s.points,90);
  assert.equal(sim.buy(s,'fever'),false);assert(sim.buy(s,'lung'));assert.equal(s.total,before);
  assert.equal(sim.buy(sim.create(one,'response'),'fever'),false);
  const a=sim.create(one),b=clone(a);assert(sim.buy(b,'pre'));run(a,20);run(b,20);assert(b.total>a.total);
});

test('presymptomatic and asymptomatic cases transmit without symptomatic patients',()=>{
  for(const key of ['p','a']){const s=sim.create(one),g=s.cs[0].g[0];g.s+=g.e+g.p+g.m;g.e=g.p=g.m=0;seed(s,key,100);sim.step(s);assert(s.cs[0].newCases>0);}
});

test('mask scarcity, panic demand, rationing and production affect real protection',()=>{
  const a=sim.create(one,'response');seed(a,'m',5000);const c=a.cs[0];c.reported=5000;c.stock=0;c.production=1000;c.manual.masks=true;
  const b=clone(a);b.cs[0].manual.ration=true;sim.step(a);sim.step(b);
  assert(a.cs[0].shortage);assert(a.cs[0].medicalPPE<b.cs[0].medicalPPE);
  const d=clone(a);assert(sim.invest(d,0,'factory'));assert(d.cs[0].production>a.cs[0].production);
  assert.equal(d.budget,a.budget-18);assert(d.news.some(n=>n.title.includes('扩建')));
});

test('ventilation and isolation reduce exposure; isolation does not eliminate household transmission',()=>{
  const a=sim.create(one,'response');seed(a,'m',1000);for(const p of sim.policies)a.cs[0].manual[p.id]=false;
  const b=clone(a);b.cs[0].manual.ventilation=true;b.cs[0].manual.testing=true;b.cs[0].manual.isolation=true;
  sim.step(a);sim.step(b);assert(b.cs[0].newCases<a.cs[0].newCases);assert(b.cs[0].routes.household>0);
});

test('school closure and remote work change contacts and society, support eases learning harm',()=>{
  const a=sim.create(one,'response');seed(a,'m',1000);for(const p of sim.policies)a.cs[0].manual[p.id]=false;
  const b=clone(a);b.cs[0].manual.schools=true;b.cs[0].manual.remote=true;const c=clone(b);c.cs[0].manual.support=true;
  run(a,10);run(b,10);run(c,10);
  assert(b.cs[0].routes.school<a.cs[0].routes.school);assert(b.cs[0].routes.work<a.cs[0].routes.work);
  assert(b.cs[0].education<a.cs[0].education);assert(c.cs[0].education>b.cs[0].education);assert(b.cs[0].economy<a.cs[0].economy);
});

test('case reporting uses measured onset-to-isolation delay and is distinct from all infections',()=>{
  const s=sim.create(one,'response');s.cs[0].manual.testing=true;
  run(s,4);assert.equal(s.cs[0].detected,0);sim.step(s);assert(s.cs[0].detected>0);assert(s.cs[0].reported<s.cs[0].active);
});

test('health codes have geographic and date gates and are removed by new-ten-measures date',()=>{
  const s=sim.create([{...one[0],nb:[1]},{...one[0],n:'测试地区',nb:[0]}],'response');
  s.cs[0].manual.codes=true;sim.step(s);assert.equal(s.cs[0].pol.codes,false);
  s.day=sim.dayOf('2020-02-11')-1;s.cs.forEach(c=>c.reported=1000);sim.step(s);
  assert(s.cs[0].pol.codes);assert(s.cs[0].red>0&&s.cs[0].yellow>0&&s.cs[0].falseFlags>0);assert.equal(s.cs[1].pol.codes,false);
  s.day=sim.dayOf('2022-12-07')-1;sim.step(s);assert.equal(s.cs[0].red,0);assert.equal(s.cs[0].yellow,0);assert.equal(s.cs[0].pol.codes,false);
});

test('vaccination uses observed supply, product interval and delayed protection',()=>{
  const s=sim.create(one,'response');s.cs[0].manual.vaccination=true;sim.step(s);assert.equal(s.cs[0].g[0].v1,0);
  s.day=sim.dayOf('2020-12-15')-1;sim.step(s);const c=s.cs[0];
  assert(c.g[0].v1>0);assert.equal(c.g[1].v1,0);assert.equal(c.coverage,0);
  assert(Math.abs(c.dosesToday-cal.doseSupply(s.day,c.pop))<1e-6);
  run(s,27);assert.equal(c.coverage,0);sim.step(s);assert(c.coverage>0);assert.equal(c.severeProtection,0);
  run(s,13);assert.equal(c.severeProtection,0);sim.step(s);assert(c.severeProtection>0);
});

test('boosters respect eligibility and retain existing protection during the delay',()=>{
  const s=sim.create(one,'response');s.day=sim.dayOf('2022-02-01')-1;const c=s.cs[0],g=c.g[1];
  c.manual.vaccination=false;c.manual.booster=true;g.v1=g.v2=10000;g.vax=[{dose:2,day:s.day-180,n:10000}];
  const unboosted=clone(s);unboosted.cs[0].manual.booster=false;
  sim.step(s);assert(g.vb>0);run(unboosted,1);assert(g.vi>=unboosted.cs[0].g[1].vi);
  run(s,14);run(unboosted,14);assert(g.vi>unboosted.cs[0].g[1].vi);assert(g.vs>unboosted.cs[0].g[1].vs);
});

test('insufficient ICU capacity raises deaths; vaccines are prevention rather than treatment',()=>{
  const a=sim.create(one);seed(a,'c',5000);a.cs[0].icu=1;const b=clone(a);b.cs[0].icu=100000;
  sim.step(a);sim.step(b);assert(a.dead>b.dead);
  const g=clone(sim.create(one).cs[0].g[0]),v=cal.phenotype('early');cal.progress(g,v);const protectedLater=clone(g);
  protectedLater.vi=.5;protectedLater.vh=protectedLater.vs=protectedLater.vd=.9;
  for(let d=0;d<400;d++){cal.progress(g,v);cal.progress(protectedLater,v);}
  assert(Math.abs(g.d-protectedLater.d)<1e-9,'vaccination cannot change existing infected cohort risk');
});

test('response controls are limited to home region and no budget affects only that region',()=>{
  const s=sim.create([{...one[0],nb:[1]},{...one[0],n:'测试地区',nb:[0]}],'response');
  assert.equal(sim.setPolicy(s,1,'testing',true),false);assert.equal(sim.invest(s,1,'factory'),false);
  assert(sim.setPolicy(s,0,'testing',true));s.budget=0;s.cs.forEach(c=>c.reported=5000);sim.step(s);
  assert.equal(s.cs[0].pol.testing,false);assert.equal(s.cs[1].pol.testing,true);
  assert.equal(sim.invest(s,0,'hospital'),false);assert(s.budget>=0);
});

test('scenario options and data are bundled into the original game page',()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  for(const id of ['covidScenarioOptions','covidResume','covidData'])assert(html.includes('id="'+id+'"'));
  assert(!html.includes('id="covidRoot"'));assert(!html.includes('id="covidStart"'));
  for(const file of ['covid-game.js','covid-evidence.js','covid-vaccination-data.js','covid-evolution.js','covid-calibration.js','covid-calibration-report.js','covid-isolation.js','covid-sim.js','covid-ui.js','covid.css']){assert(html.includes(file));assert(readFileSync(new URL('../'+file,import.meta.url)).length>0);}
});

test('classic browser boot is not mistaken for Node when a host exposes module',()=>{
  const scripts=[],sandbox={window:{MAPDATA:{countries:[{}]}},module:{exports:{}},document:{readyState:'complete',getElementById:()=>null,createElement:()=>({}),body:{appendChild:s=>scripts.push(s)}}};
  vm.runInNewContext(readFileSync(new URL('../data.js',import.meta.url),'utf8'),sandbox);
  assert.equal(scripts.length,1);assert(scripts[0].src.startsWith('game.js?'));
});
