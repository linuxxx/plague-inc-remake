/* COVID is a scenario in the original game. Only tickSim drives its clock.
 * Compartment counts are authoritative; the map/HUD mirror them without a
 * second simulation, and DNA/evolution/mother upgrades use the original rules. */
(function(root){
  'use strict';
  const sim=root.CovidSim,KEY='plague-inc-covid-integrated-v1';
  const levels={mutation:3,lung:3,critical:4,escape:3};
  const icons={mutation:'🧬',pre:'💨',indoor:'🏠',silent:'🫥',household:'🏘️',fever:'🌡️',lung:'🫁',critical:'🏥',persistence:'⏳',waning:'🛡️',escape:'🧬'};
  const nodes=sim.nodes.map(n=>({id:'cv_'+n.id,covidId:n.id,scenario:'covid',n:n.name,ic:icons[n.id]||({'传播':'💨','病程':'🩺','适应':'🧬'}[n.branch]),c:n.cost,
    cat:{'传播':'tra','病程':'sym','适应':'abi'}[n.branch],group:n.group||({mutation:'传播变异',escape:'免疫逃逸',pre:'隐匿传播',silent:'隐匿传播',indoor:'室内与聚集',household:'家庭与接触',fever:'上呼吸道',lung:'肺部损伤',critical:'肺部损伤'}[n.id]||'免疫与病程适应'),
    req:root.CovidEvolution.prerequisites(n).map(id=>'cv_'+id),systemLevel:n.level||levels[n.id]||1,desc:'即时游戏效果：'+(n.branch==='传播'?'传播加速；':n.branch==='病程'?'降低康复、提高当前感染者死亡风险；':'拖慢解药研发；')+n.desc.replace(/疫苗/g,'免疫').replace(/不更改历史流行株或已有病程/g,'按当前进化立即更新游戏速率')}));
  const active=s=>s?.scenario==='covid';
  function initialize(s){
    s.rules=root.campaignRules(s.pid,s.diff,s.covidChapter);
    s.scenario='covid';s.covid=sim.create(root.MAPDATA.countries,'pathogen',undefined,{chapter:s.covidChapter||'winter',openEnded:true,gameplay:true});
    s.covidRemainder=0;s.covidNewsKeys=[];s.strategy=null;s.firstHumanCase=true;s.originType='human';
    s.motherCountry=s.covid.origin;s.named=true;s.name=s.pendingName||'新冠肺炎';s.cureOn=false;
    // One DNA wallet: retain classic difficulty costs, bubble collection and
    // mother thresholds. Clinical calibration never depends on difficulty.
    s.covid.points=s.dna;
    sync(s);news(s);
  }
  function sync(s){
    const v=s.covid;s.day=v.day-v.startDay;
    s.inf=v.active;s.dead=v.dead;s.uniqueInfected=v.first;s.totalPop=v.pop;
    s.recovered=0;s.ctryCount=0;s.reportedCount=0;s.reinfections=Math.max(0,v.total-v.first);
    s.dailyNew=0;
    s.cs.forEach((c,i)=>{
      const q=v.cs[i],was=c.everInf;
      c.pop=q.pop;c.inf=q.active;c.dead=q.dead;c.recovered=q.g.reduce((a,g)=>a+g.r,0);
      c.uniqueInfected=q.g.reduce((a,g)=>a+g.first,0);c.everInf=q.total>=1;
      if(c.everInf&&!was)c.firstCaseAt=s.day;
      if(q.reported>=1&&c.reportedAt===null)c.reportedAt=s.day;
      c.responseLevel=q.pol.distancing?3:q.pol.isolation||q.pol.testing?2:c.reportedAt!==null?1:0;
      c.airC=c.seaC=c.landC=false; // No invented blanket closure from a policy label.
      c.covidIndex=i;s.recovered+=c.recovered;s.dailyNew+=q.newCases;
      if(c.everInf)s.ctryCount++;if(c.reportedAt!==null)s.reportedCount++;
      // The clinical engine mixes imports rather than identifying one source.
      // Pulse actual new cases; do not invent a China-to-every-country route.
      if(q.newCases>=1)s.localTransmissionEvents.push({pathway:'air',country:i});
    });
    s.cure=s.cure||0;s.cureRate=s.cureRate||0;s.peakShare=Math.max(s.peakShare,s.inf/s.totalPop);s.covid.points=s.dna;
  }
  function news(s){
    for(const n of s.covid.news.slice().reverse()){
      const key=n.day+'|'+n.title;if(s.covidNewsKeys.includes(key))continue;
      s.covidNewsKeys.push(key);root.addNews(s,sim.dateOf(n.day)+' · '+n.title+'：'+n.text,false);
      root.pushFlash(s,'疫情通报',n.title,n.text,false,'news');
    }
  }
  // Campaign economy only. The clinical timeline never reads these counters.
  function updateEndgame(s, earnedToday, previousDead, previousActive) {
    if (s.over || s.day < 90) return;
    const progress = s.covidEndgame || (s.covidEndgame = {dryDays:0,quietDays:0,stalemateDays:0});
    progress.quietDays = s.inf < 1 && s.dailyNew < 1 ? progress.quietDays+1 : 0;
    const remaining = nodes.filter(n=>!s.owned[n.id]);
    progress.stalemateDays = remaining.length===0 && Math.floor(s.dead)===Math.floor(previousDead) && Math.round(s.inf)===Math.round(previousActive)
      ? progress.stalemateDays+1 : 0;
    if (progress.quietDays>=14 || progress.stalemateDays>=60) {
      const cause=progress.quietDays>=14?'连续14个游戏日，全球活动病例和每日新增均不足一人。':'全部进化已完成，连续60个游戏日没有新增整人死亡，仍有人类存活。';
      root.endGame(s,false,cause,progress.quietDays>=14?'传播链消退':'长期僵持');
      s.covid.phase='ended';
      return;
    }
    progress.dryDays = earnedToday>0 ? 0 : Math.min(7,progress.dryDays+1);
    if (progress.dryDays<7 || s.inf<1 || !remaining.length) return;
    // Let the player save for any available choice even if a cheaper one
    // is already affordable. Stop issuing points once that budget is full.
    const choices = remaining.filter(n=>root.nodeUnlocked(s,n) && n.req.every(id=>s.owned[id]));
    const next = root.nextSystemTier(s);
    const tierGap = next && s.purchasedEvolutions>=next.evolutions ? Math.max(0,next.points-s.dnaEarned) : 0;
    const target = Math.max(tierGap ? s.dna+tierGap : 0,...choices.map(n=>root.nodeCost(s,n)));
    if (s.dna<target) {
      root.creditDna(s,Math.min(1,target-s.dna));
      s.covid.points=s.dna;
    }
  }
  function tick(s,dt){
    s.covidRemainder+=dt;
    while(s.covidRemainder+1e-9>=1&&!s.over){
      s.covidRemainder=Math.max(0,s.covidRemainder-1);
      const before=s.covid.earned, previousDead=s.dead, previousActive=s.inf;sim.step(s.covid);
      root.creditDna(s,Math.max(0,s.covid.earned-before));
      s.dnaBubbleReserve+=Math.max(0,s.covid.earned-before)*.4;
      sync(s);news(s);root.GameResearch.covidTick(s);
      checkEnd(s);
      updateEndgame(s,s.covid.earned-before,previousDead,previousActive);
    }
  }
  function checkEnd(s){
    if(s.cure>=100){root.endGame(s,false,'人类完成解药研发，疫情被控制。','解药完成');s.covid.phase='ended';}
    else if(s.totalPop-s.dead<1){root.endGame(s,true,'全球剩余存活人口不足1人，人类灭绝。','人类灭绝');s.covid.phase='ended';}
    else if(s.inf<1e-6&&s.day>0){root.endGame(s,false,'所有传播链均已消退，仍有人类存活。','传播链消退');s.covid.phase='ended';}
  }
  function evolve(s,node,remove=false){
    if(remove)s.covid.owned=s.covid.owned.filter(id=>id!==node.covidId);
    else if(!s.covid.owned.includes(node.covidId))s.covid.owned.push(node.covidId);
    s.covid.waveChanged=true;s.covid.points=s.dna;if(s.cureOn)s.cureRate=root.GameResearch.covidRate(s);
  }
  function snapshot(s,c){
    const q=s.covid.cs[c.i],parts=q.transmission;
    return {dailyNew:q.newCases,dailyRecovered:q.dailyRecovered||0,dailyDeaths:q.dailyDeaths||0,dailyReinfection:0,
      components:[{id:'air',daily:parts.air},{id:'close',daily:parts.close},{id:'surface',daily:parts.surface}]};
  }
  function exposure(s,c,n){
    const q=s.covid.cs[c.i];q.gameExposurePressure=(q.gameExposurePressure||0)+Math.max(0,n);
    s.covid.waveChanged=true;
  }
  function serialize(s){
    if(!active(s))return null;
    return JSON.stringify({version:1,state:s},(key,value)=>['bubbles','routeEvents','localTransmissionEvents'].includes(key)?[]:key==='el'?undefined:value);
  }
  function restore(raw){
    const saved=JSON.parse(raw),s=saved?.state;
    if(s?.covid){sim.migrate(s.covid);s.covid.openEnded=true;if(s.resultKind==='scenario'){s.over=false;s.win=false;s.reason='';s.resultKind=null;s.covid.phase='playing';for(const o of s.evolutionObservations||[]){delete o.end;delete o.after;}}}
    if(saved?.version!==1||!active(s)||s.pid!=='covid'||!sim.valid(s.covid)||s.covid.role!=='pathogen'
      ||s.cs?.length!==root.MAPDATA.countries.length||s.covid.cs.length!==s.cs.length
      ||!s.cs.every((c,i)=>c.i===i&&c.n===root.MAPDATA.countries[i].n&&s.covid.cs[i].name===c.n)
      ||!['dna','dnaEarned','purchasedEvolutions','systemLevel','dnaBubbleReserve','covidRemainder'].every(k=>Number.isFinite(s[k])&&s[k]>=0)
      ||(s.covidEndgame!=null && !['dryDays','quietDays','stalemateDays'].every(k=>Number.isSafeInteger(s.covidEndgame[k]) && s.covidEndgame[k]>=0))
      ||s.systemLevel<1||s.systemLevel>5||s.covidRemainder>=1||!Array.isArray(s.covidNewsKeys)
      ||!s.owned||!Object.keys(s.owned).every(id=>nodes.some(n=>n.id===id))
      ||JSON.stringify(Object.keys(s.owned).map(id=>id.slice(3)).sort())!==JSON.stringify(s.covid.owned.slice().sort()))throw Error('新冠存档不完整或版本不兼容');
    s.diff=['easy','normal','hard'].includes(s.diff)?s.diff:'normal';
    s.p=root.PATHOGENS.covid;s.rules=s.balanceVersion===1?root.campaignRules(s.pid,s.diff,s.covidChapter||s.covid.chapter):root.DIFFICULTIES[s.diff]||root.DIFFICULTIES.normal;
    s.cure=s.cure||0;s.cureRate=s.cureRate||0;s.bubbles=[];s.routeEvents=[];s.localTransmissionEvents=[];s.speed=s.over?0:1;
    sync(s);return s;
  }
  root.CovidGame={active,nodes,initialize,sync,tick,checkEnd,evolve,snapshot,exposure,serialize,restore,KEY};
})(typeof window==='undefined'?globalThis:window);
