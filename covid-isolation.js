/* Dated Chinese isolation rules, executed as weighted patient/contact cohorts.
 * Cohort members are SUBSETS of clinical compartments, never extra population.
 * Policies are sourced; detection, contact tracing and Ct interpolation are
 * explicit model assumptions. PCR positivity is not infectiousness. */
(function(root){
 'use strict';
 const start=Date.UTC(2019,11,31),day=d=>Math.round((Date.parse(d+'T00:00:00Z')-start)/86400000);
 const D={first:day('2020-01-22'),v8:day('2021-05-14'),v9:day('2022-03-15'),seven:day('2022-06-28'),five:day('2022-11-11'),home:day('2022-12-07'),discharge:day('2023-01-06'),end:day('2023-01-08')};
 const sources={early:'https://www.chinacdc.cn/jkyj/crb2/yl/xxgzbdgr/jsfa_xg/202409/W020240906512363927630.pdf',v8:'https://www.gov.cn/xinwen/2021-05/14/5606469/files/97921b2e20134f1faad6af9dacd51d07.pdf',v9:'https://www.beijing.gov.cn/ywdt/gzdt/202203/t20220317_2632474.html',seven:'https://www.whkfq.gov.cn/xxgk/dfhbmptlj/yqbgs/zhstc/wj/202210/t20221028_2077786.html',five:'https://www.nhc.gov.cn/xcs/zhengcwj/202211/c95de5f0be9b4e49b99517385aa662a0.shtml',home:'https://www.beijing.gov.cn/zhengce/zhengcefagui/202212/t20221207_2872301.html',end:'https://wjw.beijing.gov.cn/xwzx_20031/szyw2022/202212/t20221227_2884854.html',shedding:'https://pmc.ncbi.nlm.nih.gov/articles/PMC10277587/'};
 function policy(t){
  const p={id:'early',mandatory:t>=D.first&&t<D.end,place:t<D.v9?'medical':t<D.home?'central':'home',threshold:t<D.v9?40:35,caseFirstTest:1,caseMin:0,monitor:t<D.v9?14:7,contactCentral:14,contactHome:0,contactMonitor:0,contactTests:[14],source:sources.early};
  if(t<D.first)return {...p,id:'unrecognized',mandatory:false,contactTests:[]};
  if(t>=D.v8)Object.assign(p,{id:'v8',contactMonitor:7,contactTests:[1,4,7,14,16,21],source:sources.v8});
  if(t>=D.v9)Object.assign(p,{id:'v9',source:sources.v9});
  if(t>=D.seven)Object.assign(p,{id:'seven',contactCentral:7,contactMonitor:3,contactTests:[1,2,3,5,7,10],source:sources.seven});
  if(t>=D.five)Object.assign(p,{id:'five',contactCentral:5,contactHome:3,contactMonitor:0,contactTests:[1,2,3,5,6,8],source:sources.five});
  if(t>=D.home)Object.assign(p,{id:'home',caseFirstTest:6,caseMin:7,monitor:0,contactCentral:0,contactHome:5,contactMonitor:0,contactTests:[5],source:sources.home});
  if(t>=D.end)Object.assign(p,{id:'selfCare',mandatory:false,place:'selfCare',monitor:0,contactCentral:0,contactHome:0,contactMonitor:0,contactTests:[],source:sources.end});
  return p;
 }
 const fields=['s','e','p','a','m','w1','w2','h','hold','r'];
 const total=q=>fields.reduce((n,k)=>n+q[k],0),active=q=>q.e+q.p+q.a+q.m+q.w1+q.w2+q.h+q.hold;
 const blank=()=>Object.fromEntries(fields.map(k=>[k,0]));
 const stats=()=>({tests:0,positive:0,negative:0,releasedCases:0,releasedContacts:0,policyReleased:0,detected:0,transfers:0,admitted:0,discharged:0,home:0,central:0,medicalIsolation:0,contacts:0,monitor:0,awaitingTransfer:0,pcrHold:0,isolatedInfectious:0});
 function initialize(c,t){if(!c.china)return; c.isolation={version:1,nextId:1,cohorts:[],today:stats(),cumulative:stats(),history:[],policyId:policy(t).id};for(const g of c.g)g.hIsolation=g.hIsolation||0;}
 function record(c,t,kind,n,note){if(n<=1e-8)return;const z=c.isolation;z.today[kind]+=n;z.cumulative[kind]+=n;if(n>=.5)z.history.unshift({day:t,kind,n,note});z.history=z.history.slice(0,45);}
 function make(c,g,t,type,values,clear=11){return {id:c.isolation.nextId++,group:g,start:t,lastExposure:t,type,voluntary:!policy(t).mandatory,asymptomatic:!values.m&&!values.p,place:policy(t).place,clear,streak:0,lastTest:-1,lastN:null,lastORF:null,released:false,monitorUntil:0,...blank(),...values};}
 // Six weighted strata reproduce the study's 8/12/15-day cessation quartiles
 // approximately, with a tail. They are not six observed patient records.
 const strata=[[4,.1],[7,.15],[11,.25],[14,.25],[20,.15],[30,.1]];
 function addCases(c,gi,t,values){let n=0;for(const [clear,w] of strata){const q=make(c,gi,t,'case',Object.fromEntries(fields.map(k=>[k,(values[k]||0)*w])),clear*(t<day('2021-12-01')?1.5:1));c.isolation.cohorts.push(q);n+=total(q);}record(c,t,'detected',n,'检出后进入分类管理');return n;}
 function result(q,t,p){const age=t-q.start;const thresholdAge=q.clear+(p.threshold===40?3:0);const ct=Math.max(18,Math.min(42,p.threshold+.25+(age-thresholdAge)*1.2));return {n:ct,orf:Math.max(18,ct-.25),pass:ct-.25>=p.threshold};}
 function release(c,q,t,p,reason){if(q.released)return;q.released=true;q.monitorUntil=t+p.monitor;record(c,t,q.type==='case'?'releasedCases':'releasedContacts',total(q),reason);}
 function contactPlace(q,t,p){const elapsed=t-q.lastExposure;if(elapsed<p.contactCentral)return 'central';if(elapsed<p.contactCentral+p.contactHome)return 'home';return 'monitor';}
 function begin(s,c,v){
  if(!c.china)return;if(!c.isolation)initialize(c,s.day);const z=c.isolation,p=policy(s.day);z.today=stats();z.policyId=p.id;
  // Current national rules apply prospectively to existing cohorts; elapsed
  // observation time is retained. No transition resets all clocks.
  for(const q of z.cohorts){
   if(!p.mandatory&&!q.released&&!q.voluntary){record(c,s.day,'policyReleased',total(q),'取消强制隔离，继续按病程治疗');if(q.type==='contact')release(c,q,s.day,p,'政策解除');else q.voluntary=true;}
   if(q.voluntary&&active(q)<1e-5)q.released=true;
   q.place=q.type==='case'?p.place:contactPlace(q,s.day,p);
   if(q.type==='case'){
    const elapsed=s.day-q.start;
    if((!q.released||q.hold>0)&&p.mandatory&&elapsed>=p.caseFirstTest&&q.lastTest!==s.day){
     const r=result(q,s.day,p),n=total(q);q.streak=r.pass?(q.lastTest===s.day-1?q.streak+1:1):0;q.lastTest=s.day;q.lastN=r.n;q.lastORF=r.orf;
     record(c,s.day,'tests',n,'病例复查');record(c,s.day,r.pass?'negative':'positive',n,r.pass?'双靶标达到当期解除阈值':'未达阈值，继续隔离并复查');
    }
    const ready=q.streak>=2;
    if(ready&&s.day<D.v9&&q.m>=1e-6&&q.r>0){record(c,s.day,'releasedCases',q.r,'临床恢复且核酸达标，解除早期医疗隔离');q.r=0;}
    if(!q.released&&elapsed>=Math.max(p.caseMin,s.day<D.v9&&q.asymptomatic?14:0)&&ready&&(s.day>=D.v9||q.m<1e-6))release(c,q,s.day,p,'连续两次复查达标');
    if(q.hold>0&&(ready||s.day>=D.discharge)){const g=c.g[q.group],n=q.hold;g.hIsolation-=n;g.h-=n;g.r+=n;q.r+=n;q.hold=0;record(c,s.day,'discharged',n,'临床已恢复，满足当期出院要求');}
   }else if(!q.released){
    const elapsed=s.day-q.lastExposure,limit=p.contactCentral+p.contactHome+p.contactMonitor;
    if(p.contactTests.includes(elapsed)||elapsed>limit){
     const positive=q.p+q.a+q.m;record(c,s.day,'tests',total(q),'密接定期核酸');record(c,s.day,'positive',positive,'密接阳性转病例管理');record(c,s.day,'negative',total(q)-positive,'密接阴性');q.lastTest=s.day;
     if(positive>0){addCases(c,q.group,s.day,{p:q.p,a:q.a,m:q.m});q.p=q.a=q.m=0;}
     // A latent infection can test negative; release does not erase its e count.
     if(elapsed>=limit)release(c,q,s.day,{...p,monitor:0},'观察期满且末次核酸阴性');
    }
   }
  }
  // Detect only previously untracked infections. No repeated isolation of the
  // same episode, and no new infections manufactured by a positive test.
  if(p.mandatory||c.pol.isolation){
   const E=root.CovidEvidence,delay=E.value('isolationDelay')-(c.pol.testing?E.value('tracingGain'):0),coverage=(c.pol.testing?.7:.12)*(.4+c.health*.6)+(s.owned.includes('fever')?.12:0)+root.CovidEvolution.effects(s.owned).detect;
   c.g.forEach((g,i)=>{const tracked=k=>z.cohorts.filter(q=>q.group===i).reduce((a,q)=>a+q[k],0);const f=Math.min(1,coverage/Math.max(1,delay));
    const values={a:Math.max(0,g.a-tracked('a'))*f,m:Math.max(0,g.m-tracked('m'))*f};
    if(values.a+values.m<1e-7)return;const n=addCases(c,i,s.day,values);
    if(p.mandatory&&c.pol.testing){const free=Math.max(0,g.s-tracked('s')),contacts=Math.min(free,n*3);if(contacts>0)z.cohorts.push(make(c,i,s.day,'contact',{s:contacts}));}
   });
  }
  summarize(c,s.day,v);
 }
 function reduction(q,c,t){if(c.manual.isolation===false)return 0;const p=policy(t);if(q.released)return 0;if(!p.mandatory&&!c.pol.isolation)return 0;const place=q.type==='case'?p.place:contactPlace(q,t,p);if(place==='monitor')return 0;const compliance=Math.min(1,.5+c.trust/200);return compliance*(place==='central'||place==='medical'?.98:(1-root.CovidEvidence.value('contactRatio')*.5));}
 function forceRatio(c,v,t){if(!c.isolation)return 1;const all=c.g.reduce((a,g)=>a+g.p*v.preWeight+g.a*v.asymRelative+g.m,0);const removed=c.isolation.cohorts.reduce((a,q)=>a+(q.p*v.preWeight+q.a*v.asymRelative+q.m)*reduction(q,c,t),0);return Math.max(0,1-removed/Math.max(1e-12,all));}
 function susceptible(c,i,t){return c.isolation?c.isolation.cohorts.filter(q=>q.group===i).reduce((a,q)=>a+q.s*reduction(q,c,t),0):0;}
 function afterGroup(s,c,g,i,old,flow,v,hazard){
  if(!c.isolation)return;const z=c.isolation,p=policy(s.day),duration=v.mildDays+(s.owned.includes('persistence')?1:0)+root.CovidEvolution.effects(s.owned).mildDays,waiting=s.chapter==='winter'?2/root.CovidChinaWave.parameters().hospitalDelay:1;
  for(const q of z.cohorts.filter(q=>q.group===i)){
   const exposed=q.s*(1-Math.exp(-hazard))*(1-reduction(q,c,s.day));
   const eOut=q.e/v.latent,pOut=q.p/v.pre,aOut=q.a/v.asymDays,mOut=q.m/duration,admit=q.m*(flow.admissions/Math.max(1e-12,old.m));
   const w1=q.w1*waiting,w2=q.w2*waiting,hIn=s.chapter==='winter'?w2:admit;
   const hOut=q.h*flow.hospitalDischarges/Math.max(1e-12,old.h),hDead=q.h*flow.deaths/Math.max(1e-12,old.h);
   const asym=Math.max(0,Math.min(1,v.asym+(s.owned.includes('silent')?.08:0)));
   q.s-=exposed;q.e+=exposed-eOut;q.p+=eOut*(1-asym)-pOut;q.a+=eOut*asym-aOut;q.m+=pOut-mOut;
   if(s.chapter==='winter'){q.w1+=admit-w1;q.w2+=w1-w2;}
   q.h+=hIn-hOut-hDead;q.r+=aOut+mOut-admit+hOut;
   record(c,s.day,'transfers',admit,q.place==='home'?'居家病情加重，立即进入转院队列':'病情进展，转定点医院');record(c,s.day,'admitted',hIn,'完成转院，计入临床在院人数');
   // Patients clinically ready to leave remain in real beds until PCR criteria
   // are met. From Jan 6 the PCR gate is removed, never the clinical gate.
   if(q.type==='case'&&hOut>0&&s.day<D.discharge&&q.streak<2){q.r-=hOut;q.hold+=hOut;g.r-=hOut;g.hIsolation+=hOut;g.h+=hOut;flow.symRecovered-=hOut;if(flow.recovered!==undefined)flow.recovered-=hOut;}
   for(const k of fields)q[k]=Math.max(0,q[k]);
  }
  // Recovery immunity can wane while a recovered person is still monitored.
  const recovered=z.cohorts.filter(q=>q.group===i).reduce((a,q)=>a+q.r,0);if(recovered>g.r)for(const q of z.cohorts.filter(q=>q.group===i))q.r*=g.r/Math.max(1e-12,recovered);
 }
 function summarize(c,t,v){const z=c.isolation;if(!z)return;const a=z.today;
  for(const k of ['home','central','medicalIsolation','contacts','monitor','awaitingTransfer','pcrHold','isolatedInfectious'])a[k]=0;
  z.cohorts=z.cohorts.filter(q=>!(q.type==='contact'&&q.released)&&!(q.released&&q.monitorUntil<=t&&active(q)<1e-5));
  // After compulsory testing ends, old voluntary cohorts have identical
  // future rules: no age-based PCR gates, same contact reduction and clinical
  // flows. Merge these subsets without deleting patients or inventing tests.
  const merged=new Map();z.cohorts=z.cohorts.filter(q=>{
   const earlyReady=t<D.v9&&q.type==='case'&&q.streak>=2&&t-q.start>=14;
   const voluntaryReady=t>=D.end&&q.voluntary&&q.type==='case'&&t-q.start>35;
   if((!q.released&&!earlyReady&&!voluntaryReady)||q.monitorUntil>t||q.hold>0)return true;
   const key=q.group+'|'+q.released+'|'+!!q.voluntary,prev=merged.get(key);
   if(prev){for(const k of fields)prev[k]+=q[k];return false;}
   if(!q.voluntary)q.streak=2;merged.set(key,q);return true;
  });
  for(const q of z.cohorts){const n=q.voluntary?q.e+q.p+q.a+q.m:total(q)-q.h-q.hold-q.w1-q.w2;if(!q.released){if(q.type==='contact')a.contacts+=n;else a[q.place==='central'?'central':q.place==='medical'?'medicalIsolation':'home']+=n;}if(q.monitorUntil>t||(q.type==='contact'&&q.place==='monitor'&&!q.released))a.monitor+=n;a.awaitingTransfer+=q.w1+q.w2;a.pcrHold+=q.hold;a.isolatedInfectious+=(q.p*v.preWeight+q.a*v.asymRelative+q.m)*reduction(q,c,t);}
  c.iso=a.home+a.central+a.medicalIsolation;
 }
 function valid(c,t){if(!c.china)return true;if(!Array.isArray(c.g))return false;const z=c.isolation;if(!z||z.version!==1||!Array.isArray(z.cohorts)||z.cohorts.length>6000||!Array.isArray(z.history))return false;
  if(!['today','cumulative'].every(key=>z[key]&&Object.values(z[key]).every(n=>Number.isFinite(n)&&n>=-1e-6)))return false;
  const ids=new Set();for(const q of z.cohorts){if(!q||ids.has(q.id)||!Number.isInteger(q.id)||!c.g[q.group]||!['case','contact'].includes(q.type)||!Number.isInteger(q.start)||q.start>t||!Number.isFinite(q.clear)||q.clear<0||!Number.isInteger(q.streak)||q.streak<0||!Number.isInteger(q.lastTest)||q.lastTest>t||!Number.isInteger(q.lastExposure)||q.lastExposure>t||!Number.isFinite(q.monitorUntil)||![q.lastN,q.lastORF].every(x=>x===null||(Number.isFinite(x)&&x>=0&&x<=45))||typeof q.released!=='boolean'||!fields.every(k=>Number.isFinite(q[k])&&q[k]>=-1e-6))return false;ids.add(q.id);}
  return c.g.every((g,i)=>{const qs=z.cohorts.filter(q=>q.group===i),sum=k=>qs.reduce((a,q)=>a+q[k],0),tol=Math.max(1e-5,g.pop*1e-9);return ['s','e','p','a','m','r'].every(k=>sum(k)<=g[k]+tol)&&sum('w1')<=g.hWaiting1+tol&&sum('w2')<=g.hWaiting2+tol&&sum('h')<=g.h+g.c-g.hIsolation+tol&&Math.abs(sum('hold')-g.hIsolation)<tol;});
 }
 root.CovidIsolation={D,sources,policy,initialize,begin,afterGroup,summarize,forceRatio,susceptible,valid,fields,result,addCases};
})(typeof window==='undefined'?globalThis:window);
