import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

// Synthetic game regions, not estimates of real-world epidemiology.
const regions = [
  {n:'聚居场景',pop:1_000_000,cl:'temp',w:2,hc:0.9,air:3,sea:2,c:[0,30],nb:[1]},
  {n:'乡野场景',pop:1_000_000,cl:'hot',w:0,hc:0.3,air:1,sea:1,c:[15,-30],nb:[0,2]},
  {n:'干旱场景',pop:1_000_000,cl:'arid',w:0,hc:0.4,air:1,sea:1,c:[30,30],nb:[1]},
  {n:'寒冷场景',pop:1_000_000,cl:'cold',w:2,hc:0.8,air:2,sea:1,c:[45,60],nb:[]},
];
const source = await readFile(new URL('../game.js',import.meta.url),'utf8');
const simulation = source.match(/\/\/<SIM>([\s\S]*?)\/\/<\/SIM>/)?.[1];
assert(simulation,'The simulation must remain independently testable');
const strategy = await readFile(new URL('../strategy.js',import.meta.url),'utf8');
const plain = value => JSON.parse(JSON.stringify(value));
function engine() {
  const math=Object.create(Math);
  // Keep stochastic exports/mutations out of deterministic compartment tests.
  math.random=()=>0.999999;
  const api=vm.createContext({Math:math,MAPDATA:{countries:plain(regions)}});
  vm.runInContext(strategy,api,{filename:'strategy.js'});
  vm.runInContext(simulation,api,{filename:'game.js'});
  return api;
}
function totals(s) {
  for(const key of ['inf','recovered','dead','uniqueInfected'])s[key]=s.cs.reduce((sum,c)=>sum+c[key],0);
  s.ctryCount=s.cs.filter(c=>c.everInf).length;
  s.reportedCount=s.cs.filter(c=>c.reportedAt!==null).length;
}
function setCountry(s,index,{inf=0,recovered=0,dead=0,reported=false,level=0,growth=1}={}) {
  const c=s.cs[index];
  Object.assign(c,{inf,recovered,dead,uniqueInfected:inf+recovered+dead,everInf:inf+recovered+dead>0,
    firstCaseAt:0,reportedAt:reported?0:null,responseLevel:level,recentGrowth:growth,
    responseSampleDay:s.day,responseSampleCases:inf});
  totals(s);return c;
}
function activeState(api,count=100) {
  const s=api.newGame('bacteria',0,'easy');
  s.day=10;s.dna=10000;s.systemLevel=5;
  setCountry(s,0,{inf:count});
  return s;
}
function close(a,b,message) { assert(Math.abs(a-b)<1e-7,message||`${a} differs from ${b}`); }
function conserved(s) {
  for(const c of s.cs) {
    for(const key of ['inf','recovered','dead','uniqueInfected'])assert(Number.isFinite(c[key])&&c[key]>=0,key+' must be finite and nonnegative');
    assert(c.inf+c.recovered+c.dead<=c.pop+1e-7,'Compartment population cannot exceed capacity');
    close(c.uniqueInfected,c.inf+c.recovered+c.dead,'Distinct infections count each person once');
  }
  for(const key of ['inf','recovered','dead','uniqueInfected'])close(s[key],s.cs.reduce((sum,c)=>sum+c[key],0),'Global '+key+' must equal country totals');
  assert(s.uniqueInfected<=s.totalPop+1e-7);
}

test('human cases evolve immediately, animal openings have no fixed day-six case or official response',()=>{
  const api=engine(),human=api.newGame('bacteria',0,'easy');
  assert.equal(human.inf,1);
  api.tickSim(human,1);
  assert.notEqual(human.inf,1);assert(human.recovered>0);assert.equal(human.dead,0);
  assert.equal(human.responseReports.length,0);assert.equal(human.reportedCount,0);
  assert.equal(human.news.length,0);assert.equal(human.flash.length,0);
  const animal=api.newGame('bacteria',undefined,'easy');animal.originType='animal';api.startOne(animal,0);
  assert.equal(animal.news.length,0);assert.equal(animal.flash.length,0);
  api.tickSim(animal,6);assert.equal(animal.inf,0);
  const untilCase=(animal.spilloverThreshold-animal.animalExposure)/api.animalSpilloverRate(animal);
  api.tickSim(animal,untilCase);
  assert.equal(animal.inf,1);assert.equal(animal.uniqueInfected,1);
  assert.equal(animal.responseReports.length,0);assert.equal(animal.cs[0].responseLevel,0);
  assert.equal(animal.news.filter(n=>n.includes('动物相关首例')).length,1);
  api.tickSim(animal,0.1);
  assert.equal(animal.news.filter(n=>n.includes('动物相关首例')).length,1);
  conserved(animal);conserved(human);
});

test('animal first-case timing follows region, purchased routes and run randomness, independent of tick size',()=>{
  function setup(region,random=0.5,node){
    const api=engine();api.Math.random=()=>random;
    const s=api.newGame('bacteria',undefined,'easy');s.originType='animal';api.startOne(s,region);
    s.dna=100;if(node)assert(api.buyNode(s,node));
    assert.equal(s.inf,0);
    return {api,s,delay:s.spilloverThreshold/api.animalSpilloverRate(s)};
  }
  const urban=setup(0),rural=setup(1),evolved=setup(1,0.5,'live1');
  assert(rural.delay<urban.delay);assert(evolved.delay<rural.delay);
  assert(setup(1,0.1).delay<setup(1,0.9).delay);
  for(const node of ['live1','rod1','ins1'])assert(setup(1,0.5,node).delay<rural.delay);
  const fine=setup(1),coarse=setup(1);
  for(let i=0;i<Math.floor(fine.delay);i++)fine.api.tickSim(fine.s,1);
  fine.api.tickSim(fine.s,fine.delay-fine.s.day);
  coarse.api.tickSim(coarse.s,coarse.delay);
  close(fine.s.cs[1].firstCaseAt,coarse.s.cs[1].firstCaseAt);
  assert.equal(fine.s.inf,1);assert.equal(coarse.s.inf,1);
});

test('pathogen choice changes actual spread, mutation and evolved lethality',()=>{
  const outcomes={};
  for(const pid of ['bacteria','virus','fungus','parasite']){
    const api=engine(),s=api.newGame(pid,0,'normal');s.day=10;s.dna=100;
    assert.equal(api.stats(s).let,0,'Lethal potential must not cause deaths before lethal evolution');
    assert.equal(api.stats(s).mut,s.p.mut,'The configured mutation tendency must be effective');
    const growth=api.transmissionSnapshot(s,s.cs[0]).dailyNew;
    api.Math.random=()=>0.01;
    api.tickSim(s,1);
    const mutations=Object.keys(s.owned).length;
    assert(api.buyNode(s,'ane'));
    const lethality=api.stats(s).let;
    assert(api.buyNode(s,'hard1'));assert(api.buyNode(s,'reco')===false,'The mother level still gates advanced evolution');
    s.systemLevel=3;assert(api.buyNode(s,'reco'));assert(api.stats(s).mut<s.p.mut);
    outcomes[pid]={growth,mutations,lethality};
  }
  assert(outcomes.virus.growth>outcomes.bacteria.growth&&outcomes.bacteria.growth>outcomes.fungus.growth);
  assert.equal(outcomes.virus.mutations,1);
  for(const pid of ['bacteria','fungus','parasite'])assert.equal(outcomes[pid].mutations,0);
  assert(outcomes.parasite.lethality>outcomes.virus.lethality&&outcomes.virus.lethality>outcomes.bacteria.lethality);
});

test('pathogen DNA coefficients affect passive earnings but never the printed bubble reward',()=>{
  for(const pid of ['virus','fungus']){
    const api=engine(),s=api.newGame(pid,0,'normal'),reference=api.newGame(pid,0,'normal');
    s.day=reference.day=10;reference.p={...reference.p,dna:1};
    const before=s.dna,controlBefore=reference.dna;
    api.tickSim(s,1);api.tickSim(reference,1);
    close(s.dna-before,(reference.dna-controlBefore)*s.p.dna);
    s.cs[0].inf=10;s.inf=10;const points=s.dna;assert(api.popBubble(s,{t:'dna',ci:0,v:2}));
    assert.equal(s.dna,points+2,'A two-point bubble must always award exactly two points');
  }
});

test('eight cases remain silent regardless of the calendar or historical deaths',()=>{
  const api=engine(),s=activeState(api,8);
  s.day=1000;setCountry(s,0,{inf:8,dead:100000});
  api.advanceCountryResponses(s);api.advanceInternationalResponse(s);
  const actions=api.GameStrategy.advance(s.strategy,api.strategyContext(s));
  assert.equal(s.cs[0].responseLevel,0);assert.equal(s.reportedCount,0);
  assert.equal(s.responseReports.length,0);assert.equal(s.flash.length,0);assert.equal(s.cureOn,false);
  assert.equal(actions.length,0);assert.equal(s.strategy.stage,0);
  const view=api.GameStrategy.view(s.strategy,api.strategyContext(s));
  assert.equal(view.headline,'尚无公开通报');assert.equal(view.compactStatus,'');assert.equal(view.statusLines.length,0);
});

test('country measures require both local scale and elapsed observation',()=>{
  const api=engine(),s=activeState(api,8),c=s.cs[0];
  for(const level of [1,2,3]) {
    c.responseLevel=level-1;c.reportedAt=level===1?null:0;c.firstCaseAt=0;c.recentGrowth=1;
    c.inf=api.countryResponseThreshold(c,level);c.dead=0;c.recovered=0;c.uniqueInfected=c.inf;
    s.day=0;const gate=api.nextCountryResponse(s,c);
    assert(!gate.ready,'A large count alone cannot bypass the observation period');
    s.day=gate.day;c.inf=gate.threshold-1;assert(!api.nextCountryResponse(s,c).ready);
    c.inf=gate.threshold;assert(api.nextCountryResponse(s,c).ready);
    c.recentGrowth=0;assert(!api.nextCountryResponse(s,c).ready,'No growth or deaths cannot trigger escalation');
  }
  const city=api.countryResponseThreshold(s.cs[0],1),rural=api.countryResponseThreshold(s.cs[1],1);
  assert.notEqual(city,rural,'Regions differ in discovery and response conditions');
});

test('official research and strategy count current publicly reported cases only',()=>{
  const api=engine(),s=activeState(api,8);
  s.day=1000;
  setCountry(s,0,{inf:8,recovered:200000,dead:100000,reported:true,level:2,growth:-1});
  setCountry(s,1,{inf:500000});
  api.advanceInternationalResponse(s);assert.equal(s.cureOn,false,'Undiscovered cases and past deaths do not trigger research');
  const context=api.strategyContext(s);
  assert.equal(context.reportedCases,8);
  assert(!context.responseEligibleIds.includes(0),'Recovered local outbreaks cannot be selected for a new restriction');
  assert.equal(api.GameStrategy.advance(s.strategy,context).length,0);
  // Exercise the strategy fallback as well as the explicit integration field.
  delete context.reportedCases;context.responseEligibleIds=[0];
  assert.equal(api.GameStrategy.advance(s.strategy,context).length,0,'Fallback must not add historical deaths to active cases');
});

test('new restrictions target growing outbreaks, not countries whose outbreak is receding',()=>{
  const api=engine(),s=activeState(api);s.day=1000;
  setCountry(s,0,{inf:100000,reported:true,level:2,growth:-1});
  setCountry(s,1,{inf:100000,reported:true,level:2,growth:1});
  setCountry(s,2,{inf:100000,reported:true,level:3,growth:-1});
  const context=api.strategyContext(s);
  assert.deepEqual(plain(context.responseEligibleIds),[1]);
  assert.equal(context.emergencyEligibleIds.length,0);
  s.strategy.preplans=['border','border','border'];
  const closure=api.GameStrategy.advance(s.strategy,context).find(e=>e.type==='closure');
  assert.deepEqual(plain(closure.ids),[1]);
});

test('transmission upgrades affect their own pathways without instant cases or generic infectivity',()=>{
  for(const id of ['air1','wat1','live1','rod1','ins1','blo1']) {
    const api=engine(),s=activeState(api),node=api.NODES.find(n=>n.id===id);
    const before=[s.inf,s.dead,s.recovered,s.uniqueInfected,api.stats(s).inf];
    assert(api.buyNode(s,id));
    assert.deepEqual([s.inf,s.dead,s.recovered,s.uniqueInfected,api.stats(s).inf],before);
    assert.equal(s.routeEvents.length,0);assert.equal(s.localTransmissionEvents.length,0);
    api.tickSim(s,1);
    assert(s.pathwayTotals[node.pathway]>0,id+' must create actual future pathway contributions');
    for(const [pathway,count] of Object.entries(s.pathwayTotals))if(pathway!==node.pathway)assert.equal(count,0);
    assert.equal(s.dead,0,'A transmission-only purchase cannot create lethality');
    const snapshot=api.transmissionSnapshot(s,s.cs[0]);
    close(snapshot.dailyNew,snapshot.baselineDaily+snapshot.components.reduce((sum,p)=>sum+p.daily,0));
    conserved(s);
  }
});

test('water memory, seasonal activity and regional contact networks produce different behavior',()=>{
  const api=engine(),s=activeState(api);api.buyNode(s,'wat1');
  assert.equal(api.transmissionSnapshot(s,s.cs[0]).components.find(p=>p.id==='water').daily,0);
  api.tickSim(s,1);assert(s.cs[0].waterReservoir>0);
  const stored=s.cs[0].waterReservoir;s.cs[0].recovered+=s.cs[0].inf;s.cs[0].inf=0;totals(s);
  api.tickSim(s,1);assert(s.cs[0].waterReservoir<stored,'Environmental load decays after active cases disappear');
  const insects=activeState(api);api.buyNode(insects,'ins1');
  const rates=[];for(const day of [40,130]){insects.day=day;rates.push(api.transmissionSnapshot(insects,insects.cs[0]).components.find(p=>p.id==='insect').daily);}
  assert(rates[0]>rates[1],'Seasonal window changes actual contribution');
  const a=api.countryTransmissionProfile(insects.cs[0]),b=api.countryTransmissionProfile(insects.cs[1]);
  assert(a.fits.air>b.fits.air);assert(a.fits.livestock<b.fits.livestock);
  assert(api.sourceTransportPressure({inf:8})<api.sourceTransportPressure({inf:100000}),'Exports scale with source cases');
});

test('a suitable first route sustains early growth while a cold start still requires adaptation',()=>{
  const api=engine(),urban=activeState(api,1);
  const before=api.transmissionSnapshot(urban,urban.cs[0]);
  assert(before.netDaily<0);
  assert(api.buyNode(urban,'air1'));
  const after=api.transmissionSnapshot(urban,urban.cs[0]);
  assert(after.dailyNew>before.dailyNew*2,'A suitable first route visibly changes the growth rate');
  assert(after.netDaily>0,'The first suitable route should overcome early recovery');
  for(let i=0;i<120;i++)api.tickSim(urban,0.5);
  assert(urban.inf>1.5&&urban.inf<10,'Growth emerges gradually from one case, without a population jump');
  assert.equal(urban.dead,0);conserved(urban);
  const cold=api.newGame('bacteria',3,'normal');cold.day=10;cold.dna=100;
  assert(api.buyNode(cold,'air1'));
  const coldBefore=api.transmissionSnapshot(cold,cold.cs[3]);
  assert(coldBefore.netDaily<0,'A mismatched environment remains a meaningful obstacle');
  assert(api.buyNode(cold,'cold1'));
  const adapted=api.transmissionSnapshot(cold,cold.cs[3]);
  assert(adapted.dailyNew>coldBefore.dailyNew&&adapted.netDaily>0);
});

test('an opening purchase previews speed without cases and gets eight active observation days',()=>{
  const api=engine(),s=api.newGame('bacteria',0,'normal');s.dna=100;
  assert(api.buyNode(s,'air1'));
  const observation=s.evolutionObservations[0];
  assert.equal(s.day,0);assert.equal(s.inf,1);
  assert(api.transmissionSnapshot(s,s.cs[0]).dailyNew>0,'Purchased transmission acts immediately without adding cases');
  assert(observation.speedAfter>observation.speedBefore);
  assert.match(s.news[0],/新增速率 .*→.*\/天/);
  api.tickSim(s,6);api.closeEvolutionObservations(s);assert(!observation.after);
  api.tickSim(s,1);api.closeEvolutionObservations(s);assert(!observation.after);
  api.tickSim(s,1);api.closeEvolutionObservations(s);assert(observation.after);
  assert(observation.pathwayAdded>0);assert.equal(observation.end,8);
  conserved(s);
});

test('animal opening upgrades wait for the first case without reporting a false zero-speed change',()=>{
  for(const node of ['live1','rod1','ins1']){
    const api=engine(),s=api.newGame('bacteria',undefined,'normal');
    s.originType='animal';api.startOne(s,1);s.dna=100;
    assert(api.buyNode(s,node));assert.equal(s.inf,0);
    assert.match(s.news[0],/首例出现后生效/);assert(!s.news[0].includes('0→0'));
    const record=s.evolutionObservations[0];assert(record.awaitingFirstCase);
    const firstCaseDay=s.spilloverThreshold/api.animalSpilloverRate(s);
    api.tickSim(s,firstCaseDay);api.closeEvolutionObservations(s);
    assert.equal(s.inf,1);assert.equal(record.before[0],1,'The initial case is not attributed to the purchased route');
    assert.equal(record.awaitingFirstCase,false);assert(!record.after);
    api.tickSim(s,7);api.closeEvolutionObservations(s);assert(!record.after);
    api.tickSim(s,1);api.closeEvolutionObservations(s);assert(record.after);
    assert(record.pathwayAdded>0);conserved(s);
  }
});

test('recovery can outpace an unupgraded outbreak and conserves population',()=>{
  const api=engine(),s=activeState(api,1);
  assert(api.transmissionSnapshot(s,s.cs[0]).netDaily<0);
  api.tickSim(s,10);
  assert(s.inf<1);assert(s.recovered>0);assert.equal(s.dead,0);conserved(s);
  const previous=s.uniqueInfected;api.tickSim(s,1);assert(s.uniqueInfected>=previous-1e-7,'Recovery does not erase distinct past infections');conserved(s);
});

test('immune adaptation permits future reinfections without instant cases or duplicate unique coverage',()=>{
  const api=engine(),s=activeState(api,10);setCountry(s,0,{inf:10,recovered:900000});
  const before=[s.inf,s.recovered,s.dead,s.uniqueInfected];
  assert(api.buyNode(s,'immune1'));assert.deepEqual([s.inf,s.recovered,s.dead,s.uniqueInfected],before);
  api.tickSim(s,1);assert(s.reinfections>0);conserved(s);
  const covered=activeState(api,10);setCountry(covered,0,{inf:10,recovered:regions[0].pop-10});
  assert.equal(api.addEventCases(covered,covered.cs[0],3),0,'Protected recovered people are not naive susceptibles');
  api.buyNode(covered,'immune1');
  const unique=covered.uniqueInfected;
  for(let i=0;i<100;i++) {
    assert(api.addEventCases(covered,covered.cs[0],3)>0);
    // Controlled return to recovery isolates repeated circulation of the same people.
    const healed=covered.cs[0].inf-10;covered.cs[0].inf-=healed;covered.cs[0].recovered+=healed;totals(covered);
    close(covered.uniqueInfected,unique);conserved(covered);
  }
  assert(covered.reinfections>0);
  close(api.strategyContext(covered).coverage,unique/covered.totalPop);
});

test('symptom deaths and recovery are independent outgoing flows',()=>{
  const api=engine(),s=activeState(api,1000);api.buyNode(s,'ane');
  api.tickSim(s,1);assert(s.dead>0);assert(s.recovered>0);conserved(s);
  const distinct=s.uniqueInfected;
  for(let i=0;i<50&&!s.over;i++)api.tickSim(s,0.1);
  assert(s.uniqueInfected>=distinct-1e-7);conserved(s);
});

test('early lethal symptoms reduce the active carrier pool when spread is otherwise unchanged',()=>{
  const api=engine(),baseline=activeState(api,1),lethal=activeState(api,1);
  for(const id of ['mus','joi','par','tof'])assert(api.buyNode(lethal,id));
  assert.equal(api.stats(lethal).inf,api.stats(baseline).inf,'Comparison holds infectivity constant');
  assert(api.transmissionSnapshot(lethal,lethal.cs[0]).netDaily<api.transmissionSnapshot(baseline,baseline.cs[0]).netDaily);
  for(let i=0;i<100;i++){api.tickSim(baseline,0.2);api.tickSim(lethal,0.2);}
  assert.equal(baseline.dead,0);assert(lethal.dead>0);
  assert(lethal.inf<baseline.inf,'Premature lethality leaves fewer active cases');
  assert(lethal.uniqueInfected<baseline.uniqueInfected,'Fewer surviving carriers produce fewer first infections');
  conserved(baseline);conserved(lethal);
});

test('red events cannot create an infection where no active cases remain',()=>{
  const api=engine(),s=activeState(api,1000);api.buyNode(s,'immune1');
  setCountry(s,1,{inf:0});setCountry(s,2,{inf:0,recovered:500});
  for(const ci of [1,2]) {
    const before=[s.inf,s.recovered,s.dead,s.uniqueInfected,s.reinfections];
    assert.equal(api.popBubble(s,{t:'bio',ci}),false);
    assert.deepEqual([s.inf,s.recovered,s.dead,s.uniqueInfected,s.reinfections],before);
    assert.equal(s.cs[ci].inf,0);conserved(s);
  }
  const dna=s.dna;assert(!api.popBubble(s,{t:'dna',ci:1,v:2}));assert.equal(s.dna,dna);
});

test('repeated mixed-time steps keep reinfection, recovery and death within population capacity',()=>{
  const api=engine(),s=activeState(api);setCountry(s,0,{inf:120000,recovered:700000,dead:100000});
  for(const node of api.NODES)if(node.cat==='tra')assert(api.buyNode(s,node.id));
  for(const id of ['immune1','immune2','ane'])assert(api.buyNode(s,id));
  const steps=[0.0001,0.2,1,5];
  for(let i=0;i<100&&!s.over;i++) {
    const unique=s.uniqueInfected;api.tickSim(s,steps[i%steps.length]);
    assert(s.uniqueInfected>=unique-1e-7);conserved(s);
    close(api.strategyContext(s).coverage,s.uniqueInfected/s.totalPop);
  }
});

test('both ends of every transport mode honor closures and require a source case',()=>{
  for(const mode of ['air','sea','land']) {
    const api=engine(),s=activeState(api,1000),src=s.cs[0],dst=s.cs[1];
    assert(api.routeOpen(s,src,dst,mode));
    src[mode+'C']=true;assert.equal(api.seedCountry(s,dst,3,src,mode),0);src[mode+'C']=false;
    dst[mode+'C']=true;assert.equal(api.seedCountry(s,dst,3,src,mode),0);dst[mode+'C']=false;
    dst.storyClosure=true;assert.equal(api.seedCountry(s,dst,3,src,mode),0);dst.storyClosure=false;
    src.recovered=src.inf;src.inf=0;totals(s);assert.equal(api.seedCountry(s,dst,3,src,mode),0);
    src.inf=1000;src.recovered=0;src.uniqueInfected=1000;totals(s);
    assert(api.seedCountry(s,dst,3,src,mode)>0);assert.equal(s.routeEvents.length,1);conserved(s);
  }
});

test('established destinations do not consume opportunities to reach a new country',()=>{
  const api=engine(),s=activeState(api,1000);
  setCountry(s,1,{inf:5,recovered:regions[1].pop*0.99-5,growth:-1});
  s.cs[3].airC=true;
  for(let i=0;i<100;i++) {
    api.Math.random=()=>i/100;
    assert.equal(api.pickDest(s,s.cs[0],'air').i,2,'Only the unaffected reachable destination is eligible');
  }
});

test('normal and hard openings end through outbreak dynamics rather than a fixed spending deadline',()=>{
  for(const difficulty of ['normal','hard']) {
    const api=engine(),s=api.newGame('bacteria',0,difficulty);
    for(let i=0;i<400&&!s.over;i++){
      api.tickSim(s,0.5);
      if(typeof api.advanceOpeningPressure==='function')api.advanceOpeningPressure(s);
    }
    assert(s.over);assert.equal(s.resultTitle,'传播链消退');assert.equal(s.win,false);
    assert.equal(s.purchasedEvolutions,0);assert.equal(s.dead,0);assert(s.recovered>0);conserved(s);
  }
});

test('public bulletins explain actions without forced choices or game scheduler wording',()=>{
  const api=engine();
  for(const plan of ['border','clinical','research']) {
    const s=activeState(api,100000);s.day=1000;
    setCountry(s,0,{inf:100000,reported:true,level:2});
    setCountry(s,1,{inf:100000,reported:true,level:2});
    s.strategy.preplans=[plan,plan,plan];
    const actions=api.GameStrategy.advance(s.strategy,api.strategyContext(s));
    const bulletin=actions.find(e=>e.type==='bulletin');assert(bulletin);
    assert(!/复评|预案|轮次|人类对|红色气泡/.test(bulletin.title+bulletin.body));
    assert.match(bulletin.body,/现有病例/);
    assert.match(bulletin.body,/联合研究投入加成/);
    assert(bulletin.body.length<=70,'Broadcast stays short enough to read at a glance');
    assert((bulletin.body.match(/。/g)||[]).length<=2);
    assert(!('pending' in s.strategy));assert.equal(api.GameStrategy.view(s.strategy,api.strategyContext(s)).nextDay,null);
    const view=api.GameStrategy.view(s.strategy,api.strategyContext(s));
    assert(view.compactStatus.length<=30);assert(view.statusLines.length<=4);
    assert(view.history[0].effect.length>bulletin.body.length,'Detailed causality remains available in history');
    const summary=JSON.stringify(view)+JSON.stringify(api.GameStrategy.ending(s.strategy,api.strategyContext(s)));
    assert(!/当前研发速度|研发效率/.test(summary),'A research input multiplier is not presented as total research speed');
    if(plan==='border') {
      api.applyStrategyEffects(s,actions);s.cs[0].airC=true;
      const until=Math.max(...Object.values(s.strategy.closureUntil));s.day=until;
      const expired=api.GameStrategy.advance(s.strategy,api.strategyContext(s));api.applyStrategyEffects(s,expired);
      assert.equal(s.cs[0].storyClosure,false);assert.equal(s.cs[0].airC,true);
    }
  }
});

test('gold bubbles scale with active infections and slow again after recovery',()=>{
  const api=engine(),s=api.newGame('bacteria',0,'normal');
  const counts=[];
  for(const inf of [1,100,10000,1000000]){
    s.inf=inf;s.bubbleProgress={dna:0,bio:0};
    const due=api.advanceBubbleSchedule(s,60);
    counts.push(due.dna);
    assert.equal(due.bio,5,'More gold rewards must not also accelerate red transmission events');
  }
  assert.deepEqual(counts,[10,19,28,37]);
  s.inf=1;s.uniqueInfected=1000000;s.recovered=999999;s.bubbleProgress={dna:0,bio:0};
  assert.equal(api.advanceBubbleSchedule(s,60).dna,10,'Recovered historical cases must not keep rewards high');
  s.inf=1e10;assert.equal(api.dnaBubbleRate(s),1/api.BAL.dnaBubbleMinDays);
});

test('animal and human openings retain affordable first evolution without rewarding zero active cases',()=>{
  const api=engine();
  for(const origin of ['human','animal']){
    const s=api.newGame('bacteria',undefined,'normal');s.originType=origin;api.startOne(s,1);
    const due=api.advanceBubbleSchedule(s,24);
    assert.equal(due.dna,origin==='animal'?0:4);
    for(let i=0;i<due.dna;i++)api.popBubble(s,{t:'dna',ci:1,v:1});
    assert(api.buyNode(s,origin==='animal'?'live1':'air1'),'Opening rewards must allow a relevant first route');
    if(origin==='animal')assert.equal(due.bio,0);
  }
  const s=api.newGame('bacteria',0,'normal');s.inf=0;
  assert.equal(api.advanceBubbleSchedule(s,60).dna,0);
  s.over=true;s.inf=1000000;
  assert.equal(api.advanceBubbleSchedule(s,60).dna,0);
  const picking=api.newGame('bacteria',undefined,'normal');
  assert.equal(api.advanceBubbleSchedule(picking,60).dna,0);
});

test('bubble progress follows played days at either speed without backlog bursts',()=>{
  const api=engine();
  function run(step){
    const s=api.newGame('bacteria',0,'normal');s.inf=10000;
    let dna=0,bio=0;
    for(let i=0;i<Math.round(60/step);i++){
      const due=api.advanceBubbleSchedule(s,step);dna+=due.dna;bio+=due.bio;
    }
    return {dna,bio};
  }
  assert.deepEqual(run(0.1),run(0.2));assert.deepEqual(run(0.1),run(60));
  const s=api.newGame('bacteria',0,'normal');
  api.advanceBubbleSchedule(s,3);
  const progress=s.bubbleProgress.dna;
  api.advanceBubbleSchedule(s,0);assert.equal(s.bubbleProgress.dna,progress);
  s.inf=1000000;
  assert.equal(api.advanceBubbleSchedule(s,0.1).dna,0,'A rate increase must not cash in elapsed days at the new rate');
});

test('first infections create finite DNA; waiting and reinfection cannot mint repeat rewards',()=>{
  const api=engine(),s=activeState(api,1000);
  api.awardInfectionDna(s);
  const dna=s.dna,reserve=s.dnaBubbleReserve;
  for(let i=0;i<100;i++)api.awardInfectionDna(s);
  assert.equal(s.dna,dna);assert.equal(s.dnaBubbleReserve,reserve);
  s.reinfections+=10000;api.awardInfectionDna(s);assert.equal(s.dna,dna);
  s.uniqueInfected+=1000;api.awardInfectionDna(s);
  assert(s.dna>dna&&s.dnaBubbleReserve>reserve);
  while(api.reserveDnaBubble(s,2)){}
  assert.equal(api.dnaBubbleRate(s),0,'A static outbreak cannot generate an infinite bubble supply');
  s.uniqueInfected+=10000;api.awardInfectionDna(s);assert(api.dnaBubbleRate(s)>0);
});

test('global infection is not victory; collapse requires mortality and every country reached',()=>{
  const api=engine(),s=activeState(api);
  s.cs.forEach((c,i)=>setCountry(s,i,{inf:c.pop}));
  api.tickSim(s,0.1);assert(!s.over);assert(!api.victoryReached(s));
  // Human measures must continue beyond the old coverage victory threshold.
  const run=api.GameStrategy.createRun();
  const before=api.GameStrategy.view(run,api.strategyContext(s));
  assert.notEqual(before.headline,'本局结束');
  s.cs.forEach((c,i)=>setCountry(s,i,{inf:c.pop*0.05,dead:c.pop*0.95}));
  assert(api.victoryReached(s));
  s.ctryCount--;assert(!api.victoryReached(s));s.ctryCount++;
  api.tickSim(s,0.01);assert(s.over&&s.win);assert.match(s.reason,/95%/);
});

test('even a previously global outbreak can fail when all carriers recover',()=>{
  const api=engine(),s=activeState(api);s.day=100;
  s.cs.forEach((c,i)=>setCountry(s,i,{recovered:c.pop}));
  for(let i=0;i<31&&!s.over;i++)api.tickSim(s,1);
  assert(s.over&&!s.win);assert.match(s.reason,/恢复|消退/);
});

test('severity raises hospital demand and research pressure, deaths reduce real research capacity',()=>{
  const api=engine(),mild=activeState(api,100000),severe=activeState(api,100000);
  assert(api.buyNode(severe,'cou'));assert(api.buyNode(severe,'sne'));assert(api.buyNode(severe,'pne'));
  assert(api.storyHospitalized(severe)>api.storyHospitalized(mild));
  mild.cureOn=true;severe.cureOn=true;
  api.tickSim(mild,0.1);api.tickSim(severe,0.1);
  assert(severe.cureRate>mild.cureRate,'Moderate severity increases research pressure before workforce collapse');
  const full=api.researchCapacity(mild);
  mild.cs.forEach((c,i)=>setCountry(mild,i,{dead:c.pop*0.8}));
  assert(api.researchCapacity(mild)<full*0.1);
  assert(api.researchCapacity(mild)>0,'Surviving researchers still make progress');
});

test('symptom devolution costs DNA, respects dependencies and preserves past outcomes',()=>{
  const api=engine(),s=activeState(api,1000);
  for(const id of ['cou','sne','pne'])assert(api.buyNode(s,id));
  assert.equal(api.canDevolve(s,'cou'),false);
  assert.equal(api.devolveNode(s,'air1'),false);
  const before={dna:s.dna,cases:s.inf,dead:s.dead,recovered:s.recovered,sev:api.stats(s).sev};
  s.cs[0].responseLevel=2;
  const cost=api.devolveCost(s);assert(api.devolveNode(s,'pne'));
  assert.equal(s.dna,before.dna-cost);assert.equal(api.stats(s).let,0);
  assert(api.stats(s).sev<before.sev);assert.equal(s.inf,before.cases);assert.equal(s.dead,before.dead);
  assert.equal(s.recovered,before.recovered);assert.equal(s.cs[0].responseLevel,2);
  assert(api.devolveCost(s)>cost);
  const virus=api.newGame('virus',0,'normal');assert(api.devolveCost(virus)>cost);
  const investments=s.purchasedEvolutions;
  assert(api.buyNode(s,'pne'));assert.equal(s.purchasedEvolutions,investments,'Repurchasing a devolved node cannot farm mother unlock progress');
  s.dna=0;assert.equal(api.devolveNode(s,'pne'),false);
});

test('late evolution income continues without new people infected but has a finite ceiling',()=>{
  const api=engine(),s=activeState(api,1000);
  s.uniqueInfected=s.totalPop;s.inf=s.totalPop*0.3;
  const unique=s.uniqueInfected,dna=s.dna;
  api.awardLateDna(s,20);
  assert(s.dna>dna&&s.dnaBubbleReserve>6,'Sustained late cases fund evolution directly and through collection');
  assert.equal(s.uniqueInfected,unique,'Rewards must not manufacture cases');
  api.awardLateDna(s,100000);close(s.lateDnaEarned,120);
  const exhausted={dna:s.dna,reserve:s.dnaBubbleReserve};
  api.awardLateDna(s,100000);close(s.dna,exhausted.dna);close(s.dnaBubbleReserve,exhausted.reserve);
  s.dead=s.totalPop*0.5;api.awardLateDna(s,1);
  close(s.dna-exhausted.dna,28);close(s.dnaBubbleReserve-exhausted.reserve,12);
  const after=s.dna;api.awardLateDna(s,1000);close(s.dna,after,'The same deaths cannot pay twice');
});

test('late supply excludes openings, extinct outbreaks and paused or completed games',()=>{
  const api=engine(),s=activeState(api,1000);
  const initial=s.dna;
  api.awardLateDna(s,1000);assert.equal(s.dna,initial);
  s.uniqueInfected=s.totalPop;s.inf=0;api.awardLateDna(s,1000);assert.equal(s.dna,initial);
  s.inf=s.totalPop*0.3;api.awardLateDna(s,0);assert.equal(s.dna,initial);
  s.over=true;api.awardLateDna(s,1000);assert.equal(s.dna,initial);
});

test('late income is consistent across speed and step sizes',()=>{
  const api=engine(),slow=activeState(api),fast=activeState(api);
  for(const s of [slow,fast]){s.uniqueInfected=s.totalPop;s.inf=s.totalPop*0.2;s.dead=s.totalPop*0.1;}
  for(let i=0;i<200;i++)api.awardLateDna(slow,0.1);
  for(let i=0;i<100;i++)api.awardLateDna(fast,0.2);
  close(slow.dna,fast.dna);close(slow.dnaBubbleReserve,fast.dnaBubbleReserve);close(slow.lateDnaEarned,fast.lateDnaEarned);
});

test('late immune evolution requires its branches and improves future reinfection without instant cases',()=>{
  const api=engine(),s=activeState(api);s.dna=1000;
  assert.equal(api.buyNode(s,'immune3'),false);
  for(const id of ['immune1','immune2'])assert(api.buyNode(s,id));
  setCountry(s,0,{inf:10000,recovered:900000});
  const before=api.transmissionSnapshot(s,s.cs[0]),cases=s.inf,recovered=s.recovered;
  assert(api.buyNode(s,'immune3'));
  const after=api.transmissionSnapshot(s,s.cs[0]);
  assert(after.dailyReinfection>before.dailyReinfection);close(api.immunityBreakthrough(s),0.65);
  close(s.inf,cases);close(s.recovered,recovered);
});

test('DNA candidates exclude clear, recovered, dead and fractional-tail regions',()=>{const api=engine(),s=activeState(api,1000);setCountry(s,1,{inf:0,recovered:500});setCountry(s,2,{inf:.7});setCountry(s,3,{inf:2});assert.deepEqual(plain(api.bubbleCandidates(s).map(c=>c.i)),[0,3]);s.cs[3].inf=0;assert(!api.popBubble(s,{t:'dna',ci:3,v:2}));});
