/* China winter wave: fitted parameters drive the same game, not a replay of observations. */
(function(root){
 'use strict';
 const E=root.CovidEvidence,C=root.CovidCalibration,DAY=86400000,START=Date.UTC(2019,11,31);
 const dayOf=x=>(Date.parse(x+'T00:00:00Z')-START)/DAY;
 const defaults={beta1:.2,beta2:.25,beta3:.8,seed:300,asym:.12,pcrDuration:9,pcrScale:.8,antigenScale:.7,antigenDuration:1,antigenSlowDuration:14,antigenSlowShare:.25,antigenSampling:.15,hospitalDelay:3,hospitalScale:1,severeScale:1,hospitalStay:7,hospitalLongShare:.1,hospitalLongStay:25,dischargeSpeed:1,dischargeTransition:7,wardMedian:11,wardSigma:.514,antigenReportShape:3,antigenReportDays:5,antigenReportShare:.2,criticalStay:8,preCritical:3,deathCapture:.3};
 const parameters=()=>({...defaults,...root.CovidChinaFit?.parameters,...root.CovidPolicyFit?.parameters});
 // Lognormal base survival. The realised, admission-weighted duration is
 // constrained by Shanghai median 11 d / IQR 8–16 d, after discharge changes.
 function normalCDF(z){const x=Math.abs(z),t=1/(1+.2316419*x),density=.3989422804014327*Math.exp(-x*x/2);const tail=density*t*(.319381530+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));return z>=0?1-tail:tail;}
 function wardSurvival(age,p=parameters()){return age<=0?1:Math.max(1e-12,1-normalCDF(Math.log(age/p.wardMedian)/p.wardSigma));}
 // Chen et al. 2022: 25/28 positive near day 5.86; 0/28 near day 17.57.
 // Jeffreys smoothing prevents claiming zero individual positivity from n=28.
 const paired=root.CovidChinaData.clinicalEvidence.antigen.paired;
 const logit=r=>Math.log((r.positive+.5)/(r.tested-r.positive+.5));
 const antEarly=logit(paired[0]),antLate=logit(paired[1]),antScale=(paired[1].meanDaySinceOnset-paired[0].meanDaySinceOnset)/(antEarly-antLate),antMid=paired[0].meanDaySinceOnset+antScale*antEarly;
 function antigenKernel(age){return 1/(1+Math.exp((age-antMid)/antScale));}
 function phenotype(day){
  const p=parameters(),base=C.phenotype('omicron');
  const beta=day<dayOf('2022-11-11')?p.beta1:day<dayOf('2022-12-07')?p.beta2:p.beta3;
  const integral=(1-p.asym)*(base.pre*base.preWeight+base.mildDays)+p.asym*base.asymDays*base.asymRelative;
  return {...base,name:'Omicron BA.5.2 / BF.7 · 中国拟合',asym:p.asym,beta,r0:beta*integral,infectiousIntegral:integral};
 }
 function policy(day){const early=day<dayOf('2022-11-11'),controlled=day<dayOf('2022-12-07');return {masks:true,ventilation:true,testing:controlled,isolation:true,schools:false,remote:controlled,distancing:early,codes:controlled,ration:true,support:controlled,vaccination:true,booster:true};}
 function policyRatio(c,day){
  const reference={...c,pol:policy(day),trust:85,maskSupply:1,reported:c.active*.15};
  return C.policyEffects(c).combined/Math.max(.01,C.policyEffects(reference).combined);
 }
 function initialize(s){
  s.chapter='winter';s.startDay=s.day=dayOf('2022-10-22');s.endDay=dayOf('2023-02-06');s.vaccineReady=true;
  s.events=[];s.history=[];s.chinaHistory=[];s.news=[];s.waveChanged=false;
  for(const c of s.cs){
   // A dated population snapshot defines initial vaccination. Ages of old doses
   // are proxies beyond the literature curve's last observed endpoint.
   for(const g of c.g){for(const k of ['s','e','p','a','m','hWaiting1','hWaiting2','h','hCritical','hRecover','hRecover2','hRecover3','hLong1','hLong2','hLong3','stepdown','c','r','d','first'])g[k]=k==='s'?g.pop:0;}
   if(!c.china)continue;
   for(const g of c.g){g.wardCohorts=[];g.longWardCohorts=[];}
   const total=[C.observation(s.day,1).value,C.observation(s.day,2).value,C.observation(s.day,3).value];
   const snapshot=[[1304631000-239400000,1272830000-228165000,811176000-181511000],[239400000-27426000,228165000-23563000,181511000-14456000],[27426000,23563000,14456000]];
   const totals=[1304631000,1272830000,811176000];
   c.g.forEach((g,i)=>{
    const q=snapshot[i].map((n,j)=>Math.min(g.pop*.99,n*total[j]/totals[j]*c.pop/E.china.population));
    g.v1=q[0];g.v2=Math.min(q[0],q[1]);g.vb=Math.min(g.v2,q[2]);
    g.vax=[{dose:1,n:g.v1-g.v2,day:s.day-400},{dose:2,n:g.v2-g.vb,day:s.day-250},{dose:3,n:g.vb,day:s.day-120}].filter(x=>x.n>0);
    const protection=C.groupProtection(g,c.vaccineProduct,'omicron',s.day,i>0);Object.assign(g,{vi:protection.infection,vh:protection.hospital,vs:protection.severe,vd:protection.death});
    g.e=parameters().seed*g.pop/E.china.population;g.s-=g.e;g.first=g.e;
   });
   c.dosesGiven=C.observation(s.day).value*c.pop/E.china.population;c.vaccinated=c.g.reduce((a,g)=>a+g.v2,0);c.coverage=c.vaccinated/c.pop;
   c.severeProtection=c.g.reduce((a,g)=>a+g.vs*g.pop,0)/c.pop;c.pol=policy(s.day);
   c.active=c.total=c.g.reduce((a,g)=>a+g.e,0);c.rEffective=phenotype(s.day).r0*policyRatio(c,s.day)*c.g.reduce((a,g)=>a+g.s*(1-g.vi),0)/c.pop;
   c.dead=0;c.reportQueue=[0,0,0,0,0,0];
   c.antigenOnsets=[];
   c.wave={antigenReportPool:0,pcrPool:0,antigenTests:1500000,symRecovered:0,newDeaths:0,newSevere:0,cumulativeSevere:0,hospitalDeaths:0,cumulativeHospitalDeaths:0,pcr:0,antigen:0,reported:0};
   c.stock=c.pop*.8;c.production=c.pop*.6;c.maskSupply=1;c.medicalPPE=1;
  }
 }
 function clinical(g,day=0){
  const p=parameters(),i=g.ageIndex||0;
  // Shanghai unvaccinated IFR 60–79 / 80+; under-60 reference remains a proxy.
  const fatal=[.00002,.0031,.0222][i];
  const critical=Math.max(fatal,fatal*(.0023/.0009)*p.severeScale);
  return {hospital:critical+[.0015,.018,.07][i]*p.hospitalScale,critical,fatal,
   wardSurvival:age=>wardSurvival(age,p),hospitalDelay:p.hospitalDelay,hospitalStay:p.hospitalStay,hospitalLongShare:p.hospitalLongShare,hospitalLongStay:p.hospitalLongStay,dischargeRate:1+(p.dischargeSpeed-1)*Math.max(0,Math.min(1,(day-dayOf('2023-01-06'))/p.dischargeTransition)),criticalStay:p.criticalStay,preCritical:p.preCritical};
 }
 function record(s,c,flows){
  if(!c.wave)return;
  const w=c.wave,p=parameters();w.symRecovered+=flows.symRecovered;w.newDeaths=flows.deaths;w.newSevere=flows.severe;w.cumulativeSevere+=flows.severe;
  w.pcrPool=w.pcrPool*Math.exp(-1/p.pcrDuration)+flows.symptoms+flows.asymptomatic;
  w.pcr=1-Math.exp(-p.pcrScale*w.pcrPool/c.pop);
  c.antigenOnsets.unshift(flows.symptoms+flows.asymptomatic);
  c.antigenOnsets.length=Math.min(c.antigenOnsets.length,80);
  const biological=c.antigenOnsets.reduce((sum,n,age)=>sum+n*antigenKernel(age)*Math.exp(-age/p.antigenDuration),0);
  // Reporting memory is distinct from biological antigen positivity, and is not
  // evidence that a recovered individual remains infectious.
  const shape=p.antigenReportShape,tau=p.antigenReportDays/shape;
  let factorial=1;for(let k=2;k<shape;k++)factorial*=k;
  w.antigenReportPool=c.antigenOnsets.reduce((sum,n,age)=>sum+n*Math.pow((age+1)/tau,shape-1)*Math.exp(-age/tau)/factorial,0);
  const antigenSignal=(1-p.antigenReportShare)*biological+p.antigenReportShare*w.antigenReportPool;
  w.antigenTests=antigenTests(s.day,c.pop);
  const selection=Math.pow((1500000*c.pop/E.china.population)/w.antigenTests,p.antigenSampling);
  w.antigen=1-Math.exp(-p.antigenScale*antigenSignal/c.pop*selection);
  w.hospitalDeaths=flows.deaths*p.deathCapture;if(s.day>=dayOf('2022-12-08'))w.cumulativeHospitalDeaths+=w.hospitalDeaths;
  // Before reporting changed, total symptomatic+asymptomatic diagnosis is the endpoint.
  w.reported=s.day<dayOf('2022-11-12')?c.detected:w.pcr*testing(s.day,c.pop);
  const hospital=c.g.reduce((a,g)=>a+g.h+g.c,0),severe=c.g.reduce((a,g)=>a+g.c,0);
  s.chinaHistory.push({day:s.day,wardAdmissions:flows.wardAdmissions,infections:c.newCases,attack:c.total/c.pop,pcr:w.pcr,antigen:w.antigen,reported:w.reported,hospital,severe,hospitalDeaths:w.hospitalDeaths,cumulativeHospitalDeaths:w.cumulativeHospitalDeaths,deaths:flows.deaths,
   surveySymptomatic:c.g.reduce((a,g)=>a+g.m+g.hWaiting1+g.hWaiting2+g.h+g.c,0)/c.pop,surveyRecovered:w.symRecovered/c.pop});
 }
 function antigenSampling(day,pop){
  const rows=root.CovidChinaData.records.filter(r=>r.metric==='antigen'&&Number.isFinite(r.tests)&&r.tests>0).sort((a,b)=>a.date.localeCompare(b.date));
  // Carry last available sampling volume; do not borrow future test outcomes.
  const date=new Date(START+day*DAY).toISOString().slice(0,10);
  const row=rows.filter(r=>r.date<=date).at(-1);
  return {value:(row?row.tests:1500000)*pop/E.china.population,kind:row?(row.date===date?'observed':'last'):'reference',date:row?.date??null};
 }
 function antigenTests(day,pop){return antigenSampling(day,pop).value;}
 function testing(day,pop){
  const rows=root.CovidChinaData.records.filter(r=>r.metric==='pcr');
  const target=new Date(START+day*DAY).toISOString().slice(0,10),r=rows.find(r=>r.date===target);
  return r&&Number.isFinite(r.tests)?r.tests*pop/E.china.population:0;
 }
 root.CovidChinaWave={parameters,phenotype,policy,policyRatio,initialize,clinical,record,dayOf,antigenTests,antigenSampling,wardSurvival,antigenKernel};
})(typeof window==='undefined'?globalThis:window);
