import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const ctx={window:{}};vm.createContext(ctx);
for(const file of ['game-research','map-data','covid-evidence','covid-vaccination-data','covid-evolution','covid-calibration','covid-china-data','covid-china-fit','covid-policy-fit','covid-china-wave','covid-isolation','covid-sim'])vm.runInContext(readFileSync(new URL('../'+file+'.js',import.meta.url),'utf8'),ctx);
const {CovidSim:S,CovidChinaFit:F,CovidChinaData:D,CovidChinaWave:W}=ctx.window;
const P=ctx.window.CovidPolicyFit;
const map=ctx.window.MAPDATA.countries,copy=x=>JSON.parse(JSON.stringify(x));
const create=role=>S.create(map,role,undefined,{chapter:'winter'});
const run=s=>{while(s.phase==='playing'){S.step(s);assert(S.valid(s),'invalid state on '+S.dateOf(s.day));}return s;};
const close=(a,b)=>assert(Math.abs(a-b)<=Math.max(1e-6,Math.abs(b)*1e-9),`${a} != ${b}`);

test('actual 175-region game reproduces fitted China baseline through Feb 6',()=>{
 const s=run(create('pathogen')),china=s.cs.find(c=>c.china);
 assert.equal(s.cs.length,175);assert.equal(china.g.length,3);assert.equal(S.dateOf(s.day),'2023-02-06');
 assert.equal(s.chinaHistory.length,P.baseline.length);
 for(let i=0;i<P.baseline.length;i++)for(const key of Object.keys(P.baseline[i]))close(s.chinaHistory[i][key],P.baseline[i][key]);
 assert.equal(s.phase,'ended');assert(s.events.includes(S.dayOf('2022-12-07')));
 assert(china.g[2].d/china.g[2].first>china.g[0].d/china.g[0].first);
 assert(JSON.stringify(s).length<3500000);
});

test('observed positive rates and hospital counts never force the simulated game',()=>{
 const base=run(create('pathogen')),records=D.records;D.records=records.map(r=>({...r,value:0,positive:0}));
 try{const alternate=run(create('pathogen'));assert.deepEqual(copy(alternate.cs),copy(base.cs));assert.deepEqual(copy(alternate.chinaHistory),copy(base.chinaHistory));}
 finally{D.records=records;}
});

test('known sampling volumes affect antigen observation, not disease compartments',()=>{
 const exponent=P.parameters.antigenSampling;P.parameters.antigenSampling=.2;
 const baseline=run(create('pathogen')),records=D.records;D.records=records.map(r=>r.metric==='antigen'?{...r,tests:r.tests*2}:r);
 try{const changed=run(create('pathogen'));const c=changed.cs[changed.origin],b=baseline.cs[baseline.origin];assert.deepEqual(copy(c.g),copy(b.g));assert(c.wave.antigen<b.wave.antigen);assert.equal(c.dead,b.dead);}
 finally{D.records=records;P.parameters.antigenSampling=exponent;}
});

test('policy decisions change transmission after relaxation, without replacing the curve',()=>{
 const baseline=create('response'),restricted=copy(baseline),opened=copy(baseline);
 assert(S.setPolicy(restricted,restricted.origin,'distancing',true));
 assert(S.setPolicy(restricted,restricted.origin,'schools',true));
 assert(S.setPolicy(opened,opened.origin,'isolation',false));
 run(baseline);run(restricted);run(opened);
 const last=s=>s.chinaHistory.at(-1);
 assert(last(restricted).attack<last(baseline).attack*.8);
 assert(last(opened).attack>last(baseline).attack);
 assert(restricted.cs[restricted.origin].schoolDays>0,'manual closure remains possible after Dec 7');
 assert(restricted.dead<baseline.dead);
});

test('winter checkpoint survives save/resume and rejects malformed wave data',()=>{
 const s=create('pathogen');for(let i=0;i<53;i++)S.step(s);
 const restored=copy(s);assert(S.valid(restored));run(s);run(restored);assert.deepEqual(copy(s),copy(restored));
 for(const mutate of [x=>x.endDay=99999,x=>x.cs[x.origin].wave=null,x=>x.chinaHistory[0].pcr=null,x=>x.cs[x.origin].g[1].wFatal1=NaN,x=>x.cs[x.origin].g[1].longWardCohorts=[null],x=>x.cs[x.origin].g[1].wardCohorts[0]+=100,x=>delete x.cs[x.origin].g[1].wardCohorts,x=>x.cs[x.origin].antigenOnsets=[NaN]]){const bad=copy(s);mutate(bad);assert.equal(S.valid(bad),false);}
});

test('archived v5 fitting report recomputes errors and clearly separates endpoints and holdouts',()=>{
 const byDay=new Map(F.baseline.map(r=>[r.day,r]));
 for(const metric of F.metrics){const rows=D.records.filter(r=>r.metric===metric.metric&&r.split===metric.split);assert.equal(rows.length,metric.n);close(Math.sqrt(rows.reduce((sum,r)=>sum+(byDay.get(S.dayOf(r.date))[r.metric]-r.value)**2,0)/rows.length),metric.rmse);}
 assert.equal(D.records.length,125);assert.equal(D.records.filter(r=>r.split==='holdout').length,37);
 assert(D.records.every(r=>/^https:\/\//.test(r.source)));
 const p=F.peaks.find(r=>r.metric==='pcr');assert.equal(p.errorDays,0);
 assert(F.metrics.find(r=>r.metric==='antigen'&&r.split==='holdout').rmse<.03);
 assert(F.metrics.find(r=>r.metric==='hospital'&&r.split==='holdout').relativeRMSE<.20);
 for(const comparison of F.comparison.metrics.filter(r=>['antigen','hospital'].includes(r.metric)))assert(comparison.currentRMSE<comparison.previousRMSE);
 assert.equal(D.records.filter(r=>r.previousSplit==='holdout'&&r.split==='train').length,17,'reused holdouts must be disclosed');
 assert.equal(F.parameters.hospitalLongStay,undefined,'no unconstrained 60-day mean');
 assert.equal(D.records.filter(r=>r.previousVersionSplit==='holdout'&&r.split==='train').length,1);
 assert(F.endpointComparison.some(r=>r.date==='2023-02-06'&&r.metric==='hospital'&&r.current>r.observed*1.3),'remaining tail mismatch must remain visible');
 assert(F.bounds.some(r=>r.parameter==='dischargeSpeed'&&r.atBoundary));
});

test('no-intervention response role follows same China calibration before any decision',()=>{
 const a=run(create('pathogen')),b=run(create('response'));
 assert.deepEqual(copy(a.chinaHistory),copy(b.chinaHistory));assert(b.budget>0);
 const pre=W.phenotype(S.dayOf('2022-11-10')),post=W.phenotype(S.dayOf('2022-12-07'));
 assert(post.beta>pre.beta);assert.equal(b.cs[b.origin].pol.codes,false);
});

test('short and long hospital cohorts conserve people through discharge changes',()=>{
 const {CovidCalibration:C}=ctx.window,s=create('pathogen'),g=copy(s.cs[s.origin].g[0]);
 for(const k of S.fields)g[k]=0;g.h=0;g.pop=1000;g.hRecover=g.hLong1=500;g.wardCohorts=[500];g.longWardCohorts=[500];g.h=1000;
 g.riskInitialized=false;g.vi=g.vh=g.vs=g.vd=0;
 const clinical=W.clinical(g,S.dayOf('2023-01-13')),v=W.phenotype(S.dayOf('2023-01-13'));
 assert(clinical.dischargeRate>W.clinical(g,S.dayOf('2023-01-05')).dischargeRate);
 for(let i=0;i<100;i++){C.progress(g,v,{clinical});close(S.fields.reduce((a,k)=>a+g[k],0),1000);assert(S.fields.every(k=>g[k]>=0));}
 assert(g.r>900);assert(g.hLong1+g.hLong2+g.hLong3>g.hRecover+g.hRecover2+g.hRecover3);
 assert.equal(g.d,0,'recovery-only ward cohorts cannot spontaneously die');
});

test('current antigen rates do not read future sampling volumes',()=>{
 const a=create('pathogen'),records=D.records;for(let i=0;i<75;i++)S.step(a);
 D.records=records.map(r=>S.dayOf(r.date)>a.day?{...r,tests:1}:r);
 try{const b=create('pathogen');for(let i=0;i<75;i++)S.step(b);assert.deepEqual(copy(b.chinaHistory),copy(a.chinaHistory));}
 finally{D.records=records;}
});


test('paired antigen evidence constrains detection separately from reporting memory',()=>{
 for(const r of D.clinicalEvidence.antigen.paired)close(W.antigenKernel(r.meanDaySinceOnset),(r.positive+.5)/(r.tested+1));
 assert(W.antigenKernel(18)<.02);assert(W.antigenKernel(6)>.8);
 assert(F.parameters.antigenReportDays>10,'reporting delay must not be interpreted as detected infectious duration');
});

test('admission-weighted realised ward stay meets empirical soft quantiles',()=>{
 const evidence=D.clinicalEvidence.hospital,start=S.dayOf(evidence.admissionWindow[0]),end=S.dayOf(evidence.admissionWindow[1]);
 const rows=F.baseline.filter(r=>r.day>=start&&r.day<=end),total=rows.reduce((sum,r)=>sum+r.wardAdmissions,0);
 const cdf=Array(160).fill(0),p=F.parameters;
 for(const r of rows){let fast=1;for(let age=1;age<=160;age++){
  const rate=W.clinical({},r.day+age).dischargeRate;
  fast*=Math.pow(W.wardSurvival(age)/W.wardSurvival(age-1),rate);
  cdf[age-1]+=r.wardAdmissions*(1-((1-p.hospitalLongShare)*fast+p.hospitalLongShare*W.wardSurvival(age)))/total;
 }}
 for(const q of evidence.quantiles)assert(Math.abs(cdf[q.days-1]-q.probability)<.03,'realised CDF disagrees with clinical anchor');
 for(const q of F.duration.quantiles){const t=q.model,lo=Math.floor(t),at=cdf[lo-1]+(t-lo)*(cdf[lo]-cdf[lo-1]);assert(Math.abs(at-q.probability)<1e-5);}
});


test('current policy fit errors are recalculated from the actual engine baseline, without using holdouts for fitting',()=>{
 const byDay=new Map(P.baseline.map(r=>[r.day,r]));
 for(const m of P.metrics){const rows=D.records.filter(r=>r.metric===m.metric&&r.split===m.split);close(Math.sqrt(rows.reduce((n,r)=>n+(byDay.get(S.dayOf(r.date))[r.metric]-r.value)**2,0)/rows.length),m.rmse);}
 for(const r of P.trainingRows)assert(D.records.some(x=>x.date===r.date&&x.metric===r.metric&&x.split==='train'));
 assert(P.metrics.find(r=>r.metric==='hospital'&&r.split==='holdout').relativeRMSE<.2);
 assert(P.metrics.find(r=>r.metric==='antigen'&&r.split==='holdout').rmse<.03);
});
