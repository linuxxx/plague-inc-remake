/* Numerical mappings from study endpoints to the game. No DOM or network. */
(function(root){
  'use strict';
  const E=root.CovidEvidence, clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
  const DAY=86400000,START=Date.UTC(2019,11,31);
  const series=[1,2,3,4].map(column=>(root.CovidVaccinationData?.records||[]).filter(r=>r[column]!==null).map(r=>({day:(Date.parse(r[0]+'T00:00:00Z')-START)/DAY,value:r[column],date:r[0]})));
  function observation(day,column=0){
    const rows=series[column];if(!rows.length||day<rows[0].day)return {value:null,kind:'unavailable'};
    let lo=0,hi=rows.length-1;while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(rows[mid].day<=day)lo=mid;else hi=mid-1;}
    const a=rows[lo],b=rows[lo+1];if(a.day===day)return {...a,kind:'observed'};
    if(!b)return {...a,kind:'last'};
    return {value:a.value+(b.value-a.value)*(day-a.day)/(b.day-a.day),kind:'interpolated',date:a.date,endDate:b.date};
  }
  function doseSupply(day,pop){const a=observation(day),b=observation(day-1);return a.value===null?0:Math.max(0,a.value-(b.value||0))*pop/E.china.population;}
  function curve(early,late,age,start,end){
    if(age<start)return 0;if(age>=end)return late;
    return early===0||late===0?early+(late-early)*(age-start)/(end-start):early*Math.pow(late/early,(age-start)/(end-start));
  }
  function protection(product,variant,dose,age,older=false){
    if(dose<2)return {infection:0,hospital:0,severe:0,death:0};
    const vaccine=E.vaccines[product]||E.vaccines.coronavac;
    if(variant==='omicron'){
      const d=dose>=3?3:2,[a,b]=vaccine.omicron.infection[d];
      const infection=curve(a,b,age,7,100),severe=age>=14?vaccine.omicron.severe[d][older?1:0]:0;
      // No matching hospital-admission endpoint: do not invent protection beyond infection.
      // Between days 7–13 only infection-mediated protection is represented.
      return {infection,hospital:infection,severe:Math.max(infection,severe),death:Math.max(infection,severe)};
    }
    if(age<14)return {infection:0,hospital:0,severe:0,death:0};
    const p=vaccine.preOmicron;
    const infection=product==='bnt162b2'?curve(p.infection[0],p.infection[1],age,14,134):p.infection[0];
    return {infection,hospital:Math.max(infection,p.hospital),severe:Math.max(infection,p.severe),death:Math.max(infection,p.death)};
  }
  function groupProtection(g,product,variant,day,older){
    const result={infection:0,hospital:0,severe:0,death:0};
    for(const cohort of g.vax){
      let p=protection(product,variant,cohort.dose,day-cohort.day,older);
      if(cohort.previousDay!==undefined){const old=protection(product,variant,cohort.dose-1,day-cohort.previousDay,older);for(const k in p)p[k]=Math.max(p[k],old[k]);}
      for(const k in result)result[k]+=cohort.n/g.pop*p[k];
    }
    for(const k in result)result[k]=clamp(result[k]);
    return result;
  }
  function moveDose(g,dose,day,capacity,interval){
    let used=0;const additions=[];
    for(const cohort of g.vax){
      if(cohort.dose!==dose-1||day-cohort.day<interval||used>=capacity)continue;
      const n=Math.min(cohort.n,capacity-used);cohort.n-=n;used+=n;
      additions.push({dose,day,n,previousDay:cohort.day});
    }
    g.vax=g.vax.filter(v=>v.n>1e-8).concat(additions);
    return used;
  }
  function vaccinate(s,c,v){
    const product=c.vaccineProduct,interval=E.vaccines[product].interval;
    // Real daily administered-dose changes define China's reference supply, not an
    // invented daily percentage. Other countries retain a clearly labelled proxy.
    let capacity=c.china?doseSupply(s.day,c.pop):(s.day%7===0?c.pop*.003*(.4+c.health*.6)*7:0);
    c.vaccineSupply=capacity;c.dosesToday=0;
    const order=c.china&&s.day<425?c.g.map((_,i)=>i):c.g.map((_,i)=>i).reverse();
    for(const index of order){const g=c.g[index];
      if(c.pol.vaccination){const n=moveDose(g,2,s.day,capacity,interval);capacity-=n;c.dosesToday+=n;g.v2+=n;}
      if(c.pol.booster){const n=moveDose(g,3,s.day,capacity,180);capacity-=n;c.dosesToday+=n;g.vb+=n;}
      if(c.pol.vaccination&&capacity>0){const n=Math.min(capacity,Math.max(0,g.pop*.95-g.v1));if(n>0){g.vax.push({dose:1,day:s.day,n});g.v1+=n;capacity-=n;c.dosesToday+=n;}}
      // Curve endpoints are flat beyond the observed window. Merge old eligible
      // cohorts exactly, keeping dates of recent/pending doses for delayed effects.
      for(const dose of [1,2,3]){const old=g.vax.filter(q=>q.dose===dose&&s.day-q.day>200);if(old.length>1){g.vax=g.vax.filter(q=>!old.includes(q));g.vax.push({dose,day:-10000,n:old.reduce((a,q)=>a+q.n,0)});}}
      const p=groupProtection(g,product,v.id,s.day,index>0);
      g.vi=p.infection;g.vh=p.hospital;g.vs=p.severe;g.vd=p.death;
    }
    c.dosesGiven+=c.dosesToday;c.vaccinated=c.g.reduce((a,g)=>a+g.v2,0);c.coverage=c.vaccinated/c.pop;
    c.severeProtection=c.g.reduce((a,g)=>a+g.vs*g.pop,0)/c.pop;
  }
  const asym=E.value('asym'),asymDays=6,mildDays=E.value('admission'),asymRelative=.7;
  function phenotype(id){
    const v=E.variants[id]||E.variants.early;
    const preWeight=v.preFraction/(1-v.preFraction)*mildDays/v.pre;
    const infectiousIntegral=(1-asym)*(v.pre*preWeight+mildDays)+asym*asymDays*asymRelative;
    return {...v,latent:v.incubation-v.pre,asym,asymDays,mildDays,preWeight,asymRelative,infectiousIntegral,beta:v.r0/infectiousIntegral};
  }
  function conditionalRR(outer,inner){return clamp((1-outer)/Math.max(1e-9,1-inner));}
  function progress(g,v,{exposed=0,lost=0,older=false,overload=0,ppe=1,owned=[],infectionProtection=g.vi,clinical=null,liveRisks=false}={}){
    const ex=root.CovidEvolution.effects(owned);
    const symptoms=liveRisks?root.CovidSim.nodes.filter(n=>n.branch==='病程'&&owned.includes(n.id)).length:0;
    if(liveRisks&&clinical)clinical={...clinical,dischargeRate:(clinical.dischargeRate??1)/(1+.05*symptoms)};
    const has=id=>owned.includes(id),a=clamp(v.asym+(has('silent')?.08:0));
    const admissionRisk=clinical?.hospital??(older?.14:.018),criticalRisk=clinical?clinical.critical/admissionRisk:(older?.35:.25);
    const hospital=Math.min(1-a,Math.max(admissionRisk*ex.hospital*(has('lung')?1.15:1)*(has('fever')?1.08:1),ex.risk[0],.015*symptoms)*conditionalRR(g.vh*ex.clinicalProtection,infectionProtection));
    const critical=Math.min(hospital,Math.max(admissionRisk*criticalRisk*ex.critical*(has('critical')?1.12:1),ex.risk[1],.008*symptoms)*conditionalRR(g.vs*ex.clinicalProtection,infectionProtection));
    let fatal=Math.min(critical,Math.max((clinical?.fatal??(1-Math.pow(1-E.value(older?'ifrOlder':'ifrYoung'),v.ifrScale)))*ex.fatal,ex.risk[2],.004*symptoms)*conditionalRR(g.vd*ex.clinicalProtection,infectionProtection));
    // Gameplay uses a monotone conditional critical-care fatality response.
    // Increasing admissions must not accidentally dilute the risk of current
    // critical patients. Historical calibration keeps its original IFR formula.
    if(liveRisks){const baseline=(clinical?.fatal??(1-Math.pow(1-E.value(older?'ifrOlder':'ifrYoung'),v.ifrScale)))/Math.max(1e-9,clinical?.critical??admissionRisk*criticalRisk);const fraction=Math.min(1,Math.max(ex.risk[2]/Math.max(1e-9,1-a),1-Math.pow(1-Math.min(1,baseline),ex.fatal)*Math.pow(.88,symptoms)));fatal=critical*fraction;}
    // Risk-weighted tracers travel with infected cohorts. They are subsets, not
    // additional people. Vaccinating today cannot retroactively cure yesterday's cases.
    const risks={Hospital:hospital,Critical:critical,Fatal:fatal};
    if(liveRisks&&g.riskInitialized){for(const [key,risk] of Object.entries(risks)){g['e'+key]=g.e*risk;g['p'+key]=g.p*Math.min(1,risk/Math.max(1e-9,1-a));g['m'+key]=g.m*Math.min(1,risk/Math.max(1e-9,1-a));}const ratio=critical?fatal/critical:0;g.hFatal=Math.max(g.hFatal,g.hCritical*ratio);g.cFatal=Math.max(g.cFatal,g.c*ratio);}
    if(!g.riskInitialized){
      for(const [key,risk] of Object.entries(risks)){g['e'+key]=g.e*risk;g['p'+key]=g.p*risk/(1-v.asym);g['m'+key]=g.m*risk/(1-v.asym);}
      g.hFatal=g.hCritical*(critical?fatal/critical:0);g.cFatal=g.c*(critical?fatal/critical:0);g.riskInitialized=true;
    }
    const latentOut=g.e/v.latent,preOut=g.p/v.pre,asymOut=g.a/v.asymDays,mildDuration=v.mildDays+(has('persistence')?1:0)+ex.mildDays,mildOut=g.m/mildDuration;
    const admissions=Math.min(mildOut,g.mHospital/mildDuration),criticalAdmissions=Math.min(admissions,g.mCritical/mildDuration),fatalAdmissions=Math.min(criticalAdmissions,g.mFatal/mildDuration);
    const preCritical=clinical?.preCritical??3;
    const hCriticalOut=g.hCritical/preCritical,hRecoverOut=clinical?g.hRecover*Math.min(1,(clinical.dischargeRate??1)*3/clinical.hospitalStay):g.hRecover/(E.value('onsetDischarge')-v.mildDays);
    const hRecover2Out=clinical?g.hRecover2*Math.min(1,(clinical.dischargeRate??1)*3/clinical.hospitalStay):0,hRecover3Out=clinical?g.hRecover3*Math.min(1,(clinical.dischargeRate??1)*3/clinical.hospitalStay):0;
    const longShare=clinical?.hospitalLongShare??0,longDuration=clinical?.hospitalLongStay??25;
    const hLong1Out=clinical?g.hLong1*3/longDuration:0,hLong2Out=clinical?g.hLong2*3/longDuration:0,hLong3Out=clinical?g.hLong3*3/longDuration:0;
    let hospitalRecovered=clinical?hRecover3Out+hLong3Out:hRecoverOut;
    const criticalDuration=clinical?.criticalStay??(E.value('onsetDeath')-v.mildDays-3);
    const criticalOut=g.c/criticalDuration,hFatalOut=g.hFatal/preCritical,cFatalOut=g.cFatal/criticalDuration;
    const stepdownOut=g.stepdown/(E.value('onsetDischarge')-E.value('onsetDeath'));
    const pressure=(1+clamp(overload-1,0,3)*.45)*(1+(1-ppe)*.25);
    const deaths=Math.min(criticalOut,cFatalOut*pressure);
    for(const [key,risk] of Object.entries(risks)){
      const eOut=g['e'+key]/v.latent,pOut=g['p'+key]/v.pre,mOut=g['m'+key]/mildDuration;
      g['e'+key]+=exposed*risk-eOut;g['p'+key]+=eOut-pOut;g['m'+key]+=pOut-mOut;
    }
    let hospitalIn=admissions,criticalIn=criticalAdmissions,fatalIn=fatalAdmissions;
    if(clinical){const k=2/clinical.hospitalDelay,w1=g.hWaiting1*k,w2=g.hWaiting2*k,c1=g.wCritical1*k,c2=g.wCritical2*k,f1=g.wFatal1*k,f2=g.wFatal2*k;
      g.hWaiting1+=admissions-w1;g.hWaiting2+=w1-w2;g.wCritical1+=criticalAdmissions-c1;g.wCritical2+=c1-c2;g.wFatal1+=fatalAdmissions-f1;g.wFatal2+=f1-f2;hospitalIn=w2;criticalIn=c2;fatalIn=f2;}
    g.hFatal+=fatalIn-hFatalOut;g.cFatal+=hFatalOut-cFatalOut;
    g.s+=lost-exposed;g.e+=exposed-latentOut;g.p+=latentOut*(1-a)-preOut;g.a+=latentOut*a-asymOut;g.m+=preOut-mildOut;
    g.hCritical+=criticalIn-hCriticalOut;
    if(clinical?.wardSurvival){
      // Queue members are subsets of hRecover, not extra people. Age advances
      // one real hospital day. Calendar changes alter the discharge hazard,
      // never the recorded age or an observed target number of beds.
      hospitalRecovered=0;
      for(const [field,total,share,speed] of [['wardCohorts','hRecover',1-longShare,clinical.dischargeRate??1],['longWardCohorts','hLong1',longShare,liveRisks?1/(1+.05*symptoms):1]]){
        const queue=g[field]||[],next=[];
        for(let age=0;age<queue.length;age++){
          const remain=queue[age]*Math.min(1,Math.pow(clinical.wardSurvival(age+1)/clinical.wardSurvival(age),speed));
          hospitalRecovered+=queue[age]-remain;next[Math.min(age+1,365)]=(next[Math.min(age+1,365)]||0)+remain;
        }
        next[0]=(hospitalIn-criticalIn)*share;g[field]=next;g[total]=next.reduce((sum,n)=>sum+n,0);
      }
    }else{
      g.hRecover+=(hospitalIn-criticalIn)*(1-longShare)-hRecoverOut;
      if(clinical){g.hRecover2+=hRecoverOut-hRecover2Out;g.hRecover3+=hRecover2Out-hRecover3Out;g.hLong1+=(hospitalIn-criticalIn)*longShare-hLong1Out;g.hLong2+=hLong1Out-hLong2Out;g.hLong3+=hLong2Out-hLong3Out;}
    }
    g.c+=hCriticalOut-criticalOut;g.stepdown+=criticalOut-deaths-stepdownOut;
    g.h=(g.hIsolation||0)+g.hCritical+g.hRecover+g.hRecover2+g.hRecover3+g.hLong1+g.hLong2+g.hLong3+g.stepdown;
    g.d+=deaths;g.r+=asymOut+mildOut-admissions+hospitalRecovered+stepdownOut-lost;
    return {recovered:asymOut+mildOut-admissions+hospitalRecovered+stepdownOut,wardAdmissions:hospitalIn-criticalIn,symptoms:preOut,asymptomatic:latentOut*a,deaths,admissions,severe:hCriticalOut,symRecovered:mildOut-admissions+hospitalRecovered+stepdownOut,hospitalDischarges:hospitalRecovered+stepdownOut};
  }
  function policyEffects(c){
    const p=c.pol,compliance=clamp(.5+c.trust/200),supply=c.maskSupply;
    const trialRisk=.0076,trialRR=E.value('maskRR');
    const fullMaskHazard=Math.log1p(-trialRisk*trialRR)/Math.log1p(-trialRisk);
    const mask=Math.pow(fullMaskHazard,p.masks?supply*compliance:0);
    // A joint contact-survey estimate replaces school/work multipliers; it is not
    // another independent factor to multiply on top of those same interventions.
    const joint=!!p.distancing;
    const contact=joint?1-compliance*(1-E.value('contactRatio')):(p.schools?E.value('schoolRR'):1)*(p.remote?.8:1);
    const tracing=p.testing&&p.isolation&&(p.codes||!c.china);
    const delay=E.value('isolationDelay')-(tracing?E.value('tracingGain'):0);
    const household=E.value('contactRatio');
    const weights=joint?{household,school:0,work:0,community:0}:{household,school:p.schools?0:.18,work:p.remote?.125:.25,community:1-household-.18-.25};
    const total=Object.values(weights).reduce((a,b)=>a+b,0);
    for(const key in weights)weights[key]/=total;
    const schoolVent=p.ventilation?E.value('ventRR'):1;
    const ventilation=1-weights.school*(1-schoolVent);
    const iso=c.isolation?0:p.isolation?clamp(c.reported/Math.max(1,c.active))*compliance:0;
    const isolation=1-iso*(1-weights.household)-(p.support?iso*weights.household*.2:0);
    return {mask,contact,ventilation,isolation,delay,weights,combined:mask*contact*ventilation*isolation,compliance};
  }
  function report(c,count,delay){
    const out=c.reportQueue.shift();c.reportQueue.push(0);
    const low=Math.floor(delay),fraction=delay-low;
    c.reportQueue[Math.max(0,low-1)]+=count*(1-fraction);
    c.reportQueue[Math.min(c.reportQueue.length-1,low)]+=count*fraction;
    return out;
  }
  root.CovidCalibration={observation,doseSupply,curve,protection,groupProtection,vaccinate,phenotype,progress,policyEffects,report,conditionalRR};
})(typeof window==='undefined'?globalThis:window);
