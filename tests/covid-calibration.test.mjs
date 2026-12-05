import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const x={window:{}};vm.createContext(x);
for(const f of ['game-research','map-data','covid-evidence','covid-vaccination-data','covid-evolution','covid-calibration','covid-isolation','covid-sim'])vm.runInContext(readFileSync(new URL('../'+f+'.js',import.meta.url),'utf8'),x);
const {CovidCalibration:C,CovidSim:S,CovidEvidence:E,CovidVaccinationData:D}=x.window;
const close=(a,b,t=1e-8)=>assert(Math.abs(a-b)<t,`${a} != ${b}`);
function group(){const g=S.create([{n:'中国',pop:1e6,nb:[]}]).cs[0].g[0];for(const k of S.fields)g[k]=0;g.h=0;return g;}

test('actual kernel reproduces published targets; checked-in report matches recalculation',()=>{
 const output=JSON.parse(execFileSync(process.execPath,['scripts/calibrate-covid.mjs'],{cwd:new URL('../',import.meta.url),encoding:'utf8'}));
 assert.equal(output.passed,output.checks);assert.equal(output.checks,26);
 const report=JSON.parse(readFileSync(new URL('../data/covid/calibration-report.json',import.meta.url),'utf8'));
 assert.deepEqual(output.growth,report.growth);assert.equal(report.checks.length,output.checks);
});

test('observations distinguish missing, exact, interpolated and carried-forward data',()=>{
 assert.equal(D.records.length,677);assert.equal(C.observation(S.dayOf('2020-12-14')).value,null);
 assert.equal(C.observation(S.dayOf('2020-12-15')).value,1500000);
 assert.equal(C.observation(S.dayOf('2021-06-10'),1).value,622000000);
 assert.equal(C.observation(S.dayOf('2021-08-12'),2).value,777046000);
 assert.equal(C.observation(S.dayOf('2021-08-11'),2).kind,'unavailable');
 assert.equal(C.observation(S.dayOf('2021-06-11'),1).kind,'interpolated');
 assert.equal(C.observation(S.dayOf('2023-01-08'),2).kind,'interpolated');
 assert.equal(C.observation(S.dayOf('2023-01-08'),2).value,1275997466.6666667);
});

test('clinical vaccine endpoints do not double-count infection protection',()=>{
 for(const product of Object.keys(E.vaccines))for(const older of [false,true])for(const dose of [2,3]){
  const v=C.phenotype('omicron'),base=group(),vaccinated=group(),p=C.protection(product,'omicron',dose,30,older);
  base.e=1;vaccinated.e=1-p.infection;Object.assign(vaccinated,{vi:p.infection,vh:p.hospital,vs:p.severe,vd:p.death});
  for(let d=0;d<600;d++){C.progress(base,v,{older});C.progress(vaccinated,v,{older});}
  close(1-vaccinated.d/base.d,p.death);
 }
});

test('clinical risks are frozen for infected cohorts while new infections use new protection',()=>{
 const v=C.phenotype('early'),a=group(),b=group();a.e=b.e=100;
 C.progress(a,v);C.progress(b,v);Object.assign(b,{vi:.5,vh:.8,vs:.9,vd:.9});
 for(let i=0;i<500;i++){C.progress(a,v);C.progress(b,v);}close(a.d,b.d);
 const fresh=group();Object.assign(fresh,{vi:.5,vh:.8,vs:.9,vd:.9});C.progress(fresh,v,{exposed:50});
 for(let i=0;i<500;i++)C.progress(fresh,v);close(fresh.d/a.d,.1);
});

test('joint contact restrictions replace overlapping school and work multipliers',()=>{
 const c={trust:100,maskSupply:1,reported:0,active:10,china:true,pol:{}};
 close(C.policyEffects(c).combined,1);
 c.pol.schools=true;close(C.policyEffects(c).combined,.62);
 c.pol.distancing=true;close(C.policyEffects(c).contact,2/14.6);
 c.pol.remote=true;close(C.policyEffects(c).contact,2/14.6);
 c.pol={ventilation:true};close(C.policyEffects(c).ventilation,1-.18*.39);
 c.pol.schools=true;close(C.policyEffects(c).ventilation,1);
});

test('mask project endpoint is mapped as risk, and health codes only assist tracing delay',()=>{
 const c={trust:100,maskSupply:1,reported:0,active:10,china:true,pol:{masks:true}};
 close((1-Math.exp(Math.log1p(-.0076)*C.policyEffects(c).mask))/.0076,.91);
 c.maskSupply=0;close(C.policyEffects(c).mask,1);
 c.pol={codes:true};close(C.policyEffects(c).combined,1);close(C.policyEffects(c).delay,4.6);
 c.pol.testing=c.pol.isolation=true;close(C.policyEffects(c).delay,2.7);
});

test('both vaccine products have distinct schedules and finite delayed cohort protection',()=>{
 for(const product of Object.keys(E.vaccines)){
  const g=group();g.vax=[{dose:2,day:0,n:g.pop}];
  close(C.groupProtection(g,product,'omicron',6,false).infection,0);
  assert(C.groupProtection(g,product,'omicron',7,false).infection>0);
  const end=C.groupProtection(g,product,'omicron',100,false),later=C.groupProtection(g,product,'omicron',500,false);close(end.infection,later.infection);
 }
 assert.equal(E.vaccines.bnt162b2.interval,21);assert.equal(E.vaccines.coronavac.interval,28);
});

test('response role with alternative vaccine completes full world run and resumes safely',()=>{
 const s=S.create(x.window.MAPDATA.countries,'response',undefined,{vaccineProduct:'bnt162b2'});
 for(let day=1;day<=S.END;day++){S.step(s);assert(S.valid(s),'response invalid day '+day);}
 assert.equal(s.phase,'ended');assert.equal(s.cs[s.origin].vaccineProduct,'bnt162b2');
 assert(S.valid(JSON.parse(JSON.stringify(s))));assert(JSON.stringify(s).length<3500000);
 const bad=JSON.parse(JSON.stringify(s));bad.cs[0].g[0].eFatal=null;assert.equal(S.valid(bad),false);
});

test('all fictional strategy modifiers remain stable without pretending to be baseline',()=>{
 const s=S.create([{n:'中国',pop:1e6,hc:.8,nb:[]}]);s.points=2000;
 while(s.owned.length<S.nodes.length){const before=s.owned.length;for(const n of S.nodes)if(!s.owned.includes(n.id))S.buy(s,n.id);assert(s.owned.length>before,'unreachable prerequisite');}
 for(let day=1;day<=S.END;day++){S.step(s);assert(S.valid(s),'strategy invalid day '+day);}
 assert.equal(s.owned.length,S.nodes.length);assert(s.dead>0);
});
