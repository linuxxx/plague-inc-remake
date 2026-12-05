import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';
const ctx=vm.createContext({console});ctx.window=ctx;for(const f of ['game-research','map-data','covid-evidence','covid-vaccination-data','covid-evolution','covid-calibration','covid-china-data','covid-china-fit','covid-policy-fit','covid-china-wave','covid-isolation','covid-sim'])vm.runInContext(readFileSync(new URL('../'+f+'.js',import.meta.url),'utf8'),ctx);
const S=ctx.CovidSim,I=ctx.CovidIsolation,day=S.dayOf,plain=x=>JSON.parse(JSON.stringify(x));
function fixture(date,field='m',n=100){const s=S.create([{n:'中国',pop:1000000,hc:.62,nb:[]}],'pathogen',0,{chapter:'winter',openEnded:true});s.day=day(date);const c=s.cs[0];for(const g of c.g){for(const k of S.fields)g[k]=0;g.s=g.pop;g.h=0;g.riskInitialized=false;g.wardCohorts=[];g.longWardCohorts=[];}const g=c.g[0];g.s-=n;g[field]=n;c.active=n;c.total=n;I.initialize(c,s.day);return {s,c,g};}
function begin(s,c,date){s.day=day(date);I.begin(s,c,S.stage(s));}

test('national contact schedules have independent central, home and monitoring phases',()=>{
 for(const [date,central,home,monitor,tests] of [['2021-06-01',14,0,7,[1,4,7,14,16,21]],['2022-07-01',7,0,3,[1,2,3,5,7,10]],['2022-11-11',5,3,0,[1,2,3,5,6,8]],['2022-12-07',0,5,0,[5]]]){const p=I.policy(day(date));assert.deepEqual([p.contactCentral,p.contactHome,p.contactMonitor],[central,home,monitor]);assert.deepEqual(plain(p.contactTests),tests);}
 assert.equal(I.policy(day('2023-01-08')).mandatory,false);
});
test('home release needs two passing samples, slow PCR cohorts remain beyond ten days, no automatic recovery',()=>{
 const {s,c,g}=fixture('2022-12-07');I.addCases(c,0,s.day,{m:100});const ids=c.isolation.cohorts.map(q=>q.id);const first=c.isolation.cohorts[0],slow=c.isolation.cohorts[3];
 for(let d=1;d<=6;d++){s.day=day('2022-12-07')+d;I.begin(s,c,S.stage(s));assert(!first.released);}
 assert.equal(first.streak,1);assert.equal(first.lastTest,day('2022-12-13'));
 s.day++;I.begin(s,c,S.stage(s));assert(first.released);assert(!slow.released);assert.equal(g.m,100);assert.equal(g.r,0);
 for(let d=8;d<=10;d++){s.day=day('2022-12-07')+d;I.begin(s,c,S.stage(s));}
 assert(!c.isolation.cohorts.find(q=>q.id===ids[3]).released);assert(c.isolation.cumulative.tests>0);
});
test('policy transitions retain isolation age and stop compulsory testing and contact tracing on January 8',()=>{
 const {s,c}=fixture('2022-12-05');I.addCases(c,0,s.day,{m:100});const q=c.isolation.cohorts[0],start=q.start;
 begin(s,c,'2022-12-07');assert.equal(q.place,'home');assert.equal(q.start,start);
 begin(s,c,'2023-01-08');assert(q.voluntary);assert.equal(c.isolation.today.tests,0);assert.equal(c.isolation.today.contacts,0);assert(c.isolation.today.policyReleased>0);
});
test('cohort isolation reduces actual infections; switching off response isolation does not erase patients',()=>{
 const a=fixture('2022-12-10','m',10000);I.addCases(a.c,0,a.s.day,{m:10000});
 const b=plain(a.s);b.cs[0].manual.isolation=false;S.step(a.s);S.step(b);
 assert(a.c.newCases<b.cs[0].newCases);assert(a.c.newCases>0,'household risk remains');assert(S.valid(a.s));assert(S.valid(b));
});
test('worsening patients enter transfer queue before seven days and enter actual hospital compartments',()=>{
 const {s,c,g}=fixture('2022-12-10','m',10000);I.addCases(c,0,s.day,{m:10000});s.owned=['fever','lung'];
 S.step(s);assert(c.isolation.today.transfers>0);assert(c.isolation.today.awaitingTransfer>0);assert(g.hWaiting1>0);
 for(let n=0;n<4;n++)S.step(s);assert(c.isolation.cumulative.admitted>0);assert(g.h+g.c>0);assert(S.valid(s));
 assert(Math.abs(S.fields.reduce((n,k)=>n+g[k],0)-g.pop)<1e-5);
});
test('clinical recovery still occupies a bed until PCR release; January 6 removes only PCR gate',()=>{
 const {s,c,g}=fixture('2023-01-04','hIsolation',20);g.h=20;I.addCases(c,0,s.day,{hold:20});for(const q of c.isolation.cohorts)q.clear=30;
 begin(s,c,'2023-01-05');assert.equal(g.hIsolation,20);assert.equal(g.r,0);
 begin(s,c,'2023-01-06');assert(Math.abs(g.hIsolation)<1e-9);assert(Math.abs(g.r-20)<1e-9);assert.equal(c.isolation.today.discharged,20);
});
test('corrupt isolation cohorts are rejected and saved PCR streaks resume deterministically',()=>{
 const {s,c}=fixture('2022-12-07');I.addCases(c,0,s.day,{m:100});for(let n=0;n<6;n++)S.step(s);const b=plain(s);
 for(let n=0;n<10;n++){S.step(s);S.step(b);}assert.deepEqual(plain(s),plain(b));assert(S.valid(s));
 for(const mutate of [x=>x.cs[0].isolation.cohorts[0].m=NaN,x=>x.cs[0].isolation.cohorts[0].group=99,x=>x.cs[0].isolation.cumulative.tests=-1,x=>x.cs[0].g[0].hIsolation+=100]){const bad=plain(s);mutate(bad);assert(!S.valid(bad));}
});

test('5+3 contacts change location and release only after final scheduled negative test',()=>{
 const {s,c}=fixture('2022-11-11');I.begin(s,c,S.stage(s));const q=c.isolation.cohorts.find(q=>q.type==='contact');assert(q);const start=q.start;
 c.pol.testing=false;
 for(let elapsed=1;elapsed<=8;elapsed++){s.day=start+elapsed;I.begin(s,c,S.stage(s));if(elapsed===4)assert.equal(q.place,'central');if(elapsed===5){assert.equal(q.place,'home');assert.equal(q.lastTest,s.day);}if(elapsed===7){assert(!q.released);assert.equal(q.lastTest,start+6);}if(elapsed===8)assert(q.released);}
 assert(c.isolation.cumulative.releasedContacts>0);
});
test('a positive contact test moves existing infections into case isolation without creating people',()=>{
 const {s,c,g}=fixture('2022-12-07','m',1000);I.begin(s,c,S.stage(s));const q=c.isolation.cohorts.find(q=>q.type==='contact'),n=Math.min(10,q.s);q.s-=n;q.m+=n;g.s-=n;g.m+=n;
 const before=S.fields.reduce((sum,k)=>sum+g[k],0),detected=c.isolation.cumulative.detected;s.day+=5;I.begin(s,c,S.stage(s));
 assert.equal(q.m,0);assert(c.isolation.cumulative.detected>=detected+n);assert.equal(S.fields.reduce((sum,k)=>sum+g[k],0),before);
});
