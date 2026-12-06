/* A Demon Awakens v0.5 data adapter. One original tickSim / map / DNA wallet.
 * Original trait/event deltas are retained; rate conversions are explicitly
 * documented browser-engine adaptations, not the proprietary Unity formulas. */
(function(root){
'use strict';
const D=root.DemonData,L=root.DemonLocale,KEY='plague-inc-demon-v1',num=x=>Number(x)||0,split=x=>typeof x==='string'?x.split(',').filter(Boolean):[];
// Campaign pacing is fixed when a new save starts. Earlier saves use original pacing.
const pacing = {
 easy: {income: 1, research: 1},
 normal: {income: .82, research: 30},
 hard: {income: .65, research: 65}
};
const prefix=id=>'dm_'+id;
const tierNames = [
 ['Enhanced Possession','Head In The Clouds','Seafaring','Shrewd Gaze','Increased Host Understanding','Hateful Brooding','Sensitive','Whispers','Feeding On Fear','Headache','Malice'],
 ['Aviator','Naval Mind','Multiplicative Focus','Farsighted','Moderate Host Understanding','Selective Ambiguity','Sins II','Flash Image','Phantoms','Hot Temper','Adrenaline Rage','Impaired Movement','Clot','Painful Nostalgia'],
 ['Supreme Possession','Exponential Focus','Visionary Grasp','Total Host Understanding','Selective Amnesia','Hoarding Horror','Gluttony of Terror','Night-Terrors','Murderous','Malicious Cunning','Ghoul','Impalement','Suffocate','Despair'],
 ['Total Control','Sins III','Hell','Altered Reality','Mindless Terror','Heart Break','Suicidal','Bladed Arm','Enemy Priority','Explosive Rage']
];
const tiers = new Map(tierNames.flatMap((names,i)=>names.map(name=>[name,i+2])));
const nodes=D.nodes.map(n=>({id:prefix(n.id),demonId:n.id,scenario:'demon',n:L.names[n.name][0],originalName:n.name,cat:{transmission:'tra',symptom:'sym',ability:'abi'}[n.grid_type],group:L.names[n.name][1],ic:{transmission:'👁️',symptom:'👹',ability:'⛧'}[n.grid_type],c:Math.abs(n.cost),systemLevel:tiers.get(n.name)||1,req:split(n.tech_requirement_and).map(prefix),reqAny:split(n.tech_requirement_or).map(prefix),desc:'即时效果：'+({transmission:'加强宿主链接与传播。',symptom:'降低宿主康复速度并增加致死风险。',ability:'减慢驱魔解药研发。'}[n.grid_type])+'原文：'+n.description,raw:n}));
const byName=name=>nodes.find(n=>n.originalName===name),has=(s,name)=>!!s.owned[byName(name)?.id];
// A hard campaign can bind one late-game pact. Existing campaigns keep their rules.
const pacts = {
 'Impalement': {route:'pain', base:19, rise:5, power:1.45, note:'伤害提高45%。每道圣印都要用 DNA 击碎。'},
 'Suffocate': {route:'pain', base:23, rise:5, power:1, note:'保留「碎心」。学会碎心后，可免费击碎一道圣印。'},
 'Bladed Arm': {route:'hatred', base:9, rise:3, power:1.5, note:'伤害提高50%。学会「恶意狡诈」后，每道圣印少耗 6 DNA。'},
 'Enemy Priority': {route:'hatred', base:13, rise:3, power:1, note:'每有一项顶级隐匿能力，每道圣印少耗 4 DNA（选择性遗忘、罪孽Ⅲ）。'}
};
const gates = [45,72,93];
const finishers = {'Suicidal':'pain','Explosive Rage':'hatred'};
const finalMove={pain:'Suicidal',hatred:'Explosive Rage'};
const lastWardPenalty=22;
function pactLock(s,n){
 const w=s.demon?.wards;
 if(!w)return '';
 const name=n.originalName;
 if(name==='Heart Break' && w.pact && w.pact!=='Suffocate')return 'sealed';
 if(pacts[name] && w.pact && w.pact!==name)return 'sealed';
 if(pacts[name] && !has(s,pacts[name].route==='pain'?'Pain':'Hatred'))return 'route-root';
 if(finishers[name] && pacts[w.pact]?.route!==finishers[name])return w.pact?'sealed':'choose';
 return '';
}
function wardCost(s,name,index){
 const w=s.demon.wards,p=pacts[name];
 if(name==='Suffocate' && has(s,'Heart Break') && !w.waived && index===w.cleared)return 0;
 let discount=0;
 if(name==='Bladed Arm' && has(s,'Malicious Cunning'))discount=6;
 if(name==='Enemy Priority')discount=4*(Number(has(s,'Selective Amnesia'))+Number(has(s,'Sins III')));
 const raw=w.strength[index];
 const resistance=name==='Suffocate'||name==='Enemy Priority'?12-raw:raw;
 const finalPenalty=index===gates.length-1&&!has(s,finalMove[p.route])?lastWardPenalty:0;
 return p.base+p.rise*index+resistance+finalPenalty-discount;
}
function pactNote(s,n){
 const w=s.demon?.wards,name=n.originalName,p=pacts[name];
 if(!w||!p)return '';
 const prices=gates.map((_,i)=>i<w.cleared?'已破':wardCost(s,name,i)).join(' / ');
 return p.note+' 三道印当前各需 '+prices+' DNA。';
}
function wardStatus(s){
 const w=s.demon?.wards;
 if(!w?.pact)return '';
 if(w.cleared===gates.length)return '三道圣印已破';
 const price=wardCost(s,w.pact,w.cleared);
 const timing=w.due===null?'全球死亡达 '+gates[w.cleared]+'% 时开启':'还剩 '+Math.max(0,w.due-s.day)+' 天';
 const shortfall=Math.max(0,price-Math.floor(s.dna));
 const move=byName(finalMove[pacts[w.pact].route]);
 const hint=w.cleared===2&&price>0&&!s.owned[move.id]?' · '+move.n+'可减 '+lastWardPenalty:'';
 return '圣印 '+(w.cleared+1)+'/3 · '+timing+' · 需 '+price+' DNA'+(shortfall?'，还缺 '+shortfall:'，已备齐')+hint;
}
function resolveWard(s){
 const w=s.demon?.wards;
 if(!w?.pact || w.cleared===gates.length || s.dead/s.totalPop*100<gates[w.cleared])return;
 const cost=wardCost(s,w.pact,w.cleared);
 if(s.dna>=cost){
  s.dna-=cost;
  if(cost===0)w.waived=true;
  w.cleared++;w.due=null;
  root.addNews(s,'第'+w.cleared+'道圣印已破，'+(cost?'消耗 '+cost+' DNA。':'碎心承受了反噬。'),false);
 }else if(w.due===null){
  w.due=s.day+8;
  root.addNews(s,'圣印开始闭合。八天内集齐 '+cost+' DNA，否则恶魔将被封回去。',false);
 }else if(s.day>=w.due){
  root.endGame(s,false,'第'+(w.cleared+1)+'道圣印闭合。需要 '+cost+' DNA，当时持有 '+Math.floor(s.dna)+'。','恶魔被封印');
 }
}
function random(s){s.demon.rng=(Math.imul(1664525,s.demon.rng)+1013904223)>>>0;return s.demon.rng/4294967296;}
function effects(s){
 const e={inf:num(D.global.global_infectiousness_max),sev:num(D.global.global_severity_max),let:num(D.global.global_lethality_max),land:num(D.global.land_transmission),air:num(D.global.air_transmission),sea:num(D.global.sea_transmission),urban:num(D.global.urban),rural:num(D.global.rural),hot:num(D.global.hot),cold:num(D.global.cold),humid:num(D.global.humid),arid:num(D.global.arid),wealthy:num(D.global.wealthy),poverty:num(D.global.poverty),mutation:num(D.global.mutation),requirement:num(D.global.cure_requirement_base_multipler),inefficiency:0};
 const map={infectiousness:'inf',severity:'sev',lethality:'let',land_transmission:'land',air_transmission:'air',sea_transmission:'sea',mutation:'mutation',cure_base_multiplier:'requirement',research_inefficiency_multiplier:'inefficiency'};
 for(const n of nodes)if(s.owned[n.id])for(const [k,v]of Object.entries(n.raw))if(k.startsWith('change_to_')){const field=k.slice(10),target=map[field]||field;if(target in e)e[target]+=num(v);}
 const em={globalInfectiousnessMax:'inf',globalSeverityMax:'sev',globalLethalityMax:'let',researchInefficiencyMultiplier:'inefficiency'};
 for(const [k,v] of Object.entries(s.demon?.eventEffects||{}))e[em[k]]+=v;
 // Common game feel requested by the player: every symptom adds current harm;
 // every ability slows research. Kept separate from the original raw deltas.
 const count=nodes.filter(n=>s.owned[n.id]&&n.cat==='sym').length;e.let+=count*.35;
 if(s.demon?.wards?.pact)e.let*=pacts[s.demon.wards.pact].power;
 e.symptomCount=count;
 e.researchFactor=Math.pow(.94,nodes.filter(n=>s.owned[n.id]&&n.cat==='abi').length);
 return e;
}
function stats(s){const e=effects(s);return {inf:Math.max(0,e.inf),sev:Math.max(0,e.sev),let:Math.max(0,e.let),mut:Math.max(0,e.mutation)/100};}
function totals(s){s.inf=0;s.dead=0;s.recovered=0;s.ctryCount=0;s.uniqueInfected=0;s.reportedCount=0;s.dailyNew=0;for(const c of s.cs){s.inf+=c.inf;s.dead+=c.dead;s.ctryCount+=+c.everInf;s.uniqueInfected+=Math.max(c.uniqueInfected||0,c.inf+c.dead);s.dailyNew+=c.demonLocal.newCases||0;if(c.reportedAt!==null)s.reportedCount++;}s.peakShare=Math.max(s.peakShare,s.inf/s.totalPop);}
function initialize(s){
 s.scenario='demon';s.demon={version:1,campaignPacing:1,rng:(Math.random()*4294967296)>>>0,remainder:0,earned:0,work:0,eventEffects:{},events:[],eventLog:[],ending:null};
 if(s.diff==='hard'){
  // Draw a separate, public encounter layout without advancing the scenario event stream.
  let layout=s.demon.rng;
  const strength=gates.map(()=>{layout=(Math.imul(1664525,layout)+1013904223)>>>0;return Math.floor(layout/4294967296*13);});
  s.demon.wards={strength,pact:null,cleared:0,due:null,waived:false};
 }
 s.firstHumanCase=true;s.originType='human';s.strategy=null;s.named=true;s.name=s.pendingName||'Irratus';s.cure=0;s.cureOn=false;
 for(const c of s.cs)c.demonLocal={inf:0,sev:0,let:0,order:1,research:0,corpse:.3,allow:true,actions:[],eligibleDays:{},newCases:0};
 const c=s.cs[s.motherCountry];c.inf=1;c.everInf=true;c.firstCaseAt=0;
 root.creditDna(s,Math.max(0,s.rules.openingDna-s.dna));totals(s);
 root.pushFlash(s,'A Demon Awakens','恶魔苏醒','第一个宿主听见了陌生的声音。',false,'news');
 root.addNews(s,'第一个宿主已经苏醒。',false);
}
function field(s,name){return {diseaseNoticed:s.cureOn,cureCompletePerc:s.cure/100,turnNumber:s.day,globalInfectedPerc:s.inf/s.totalPop,globalDeadPerc:s.dead/s.totalPop,totalInfected:s.inf,totalDead:s.dead,totalHealthy:Math.max(0,s.totalPop-s.inf-s.dead)}[name];}
function evaluate(s,x){
 const a=x.attrs,ch=x.children;
 if(x.tag==='LiteralVal')return a.Val==='True'?true:a.Val==='False'?false:Number(a.Val);
 if(x.tag==='FieldVal')return field(s,a.Field);
 if(x.tag==='TechVal')return !!s.owned[prefix(a.tech)]===(a.isTriggered==='true');
 if(x.tag==='EventVal')return s.demon.events.includes(a.event)===(a.isTriggered==='true');
 if(x.tag==='RandomVal'){const low=Number(a.Min),high=Number(a.Max),r=random(s);return a.IsFloat==='true'?low+r*(high-low):Math.floor(low+r*(high-low+1));}
 if(a.Field)return field(s,a.Field)===(a.Val==='True'?true:a.Val==='False'?false:Number(a.Val));
 const vals=ch.map(c=>evaluate(s,c));switch(a.CombineOp){case 'GREATER_THAN':return vals[0]>vals[1];case 'LESS_THAN':return vals[0]<vals[1];case 'PLUS':return vals.reduce((a,b)=>a+b,0);case 'OR':return vals.some(Boolean);case 'AND':return vals.every(Boolean);default:return vals.length===1?vals[0]:vals.every(Boolean);}
}
const descendants=(x,tag)=>[...(x.tag===tag?[x]:[]),...x.children.flatMap(c=>descendants(c,tag))];
function fire(s,ev){const name=ev.attrs.Name;s.demon.events.push(name);for(const effect of descendants(ev,'Effect')){const a=effect.attrs,value=Number(descendants(effect,'LiteralVal')[0].attrs.Val);s.demon.eventEffects[a.Field]=(s.demon.eventEffects[a.Field]||0)+(a.Op==='MINUS'?-value:value);}
 const line=L.events[name];s.demon.eventLog.unshift({day:s.day,id:name,title:line[0],text:line[1]});s.demon.eventLog=s.demon.eventLog.slice(0,60);
 if(!name.startsWith('Null')){root.addNews(s,line[0]+'：'+line[1],false);root.pushFlash(s,'深夜广播',line[0],line[1],false,'news');}
}
function events(s,skipOpening=false){for(const ev of D.events){if(skipOpening&&['Faithful','Corrupt','Null','Null 2'].includes(ev.attrs.Name))continue;if(s.demon.events.includes(ev.attrs.Name))continue;const condition=ev.children.find(c=>['DiseaseCondition','LocalCondition'].includes(c.tag));let ok=evaluate(s,condition);
 // The original narrow progress windows can be jumped in a discrete day.
 // Fire crossed milestones once; never fire again after research setbacks.
 const threshold={'Cure 25%':25,'Cure 50%':50,'Cure 75%':75}[ev.attrs.Name];if(threshold)ok=s.cure>=threshold;
 if(ok)fire(s,ev);
}}
function government(s,e){const gp=s.inf/s.totalPop*50+s.dead/s.totalPop*60+Math.max(0,e.sev)*.5;
 for(const c of s.cs){const q=c.demonLocal,local=c.inf/c.pop*50+c.dead/c.pop*60+Math.max(0,e.sev+q.sev)*.5;if(!s.cureOn)continue;
 for(const a of D.government){if(q.actions.includes(a.id)||(!q.allow&&a.id!=='government_has_collapsed'))continue;
 const lp=num(a.trigger_local_priority),gl=num(a.trigger_global_priority);if(!((lp>0&&local>=lp)||(gl>0&&gp>=gl)))continue;
 if(c.dead/c.pop<num(a.condition_population_dead)||Math.max(0,e.sev+q.sev)<num(a.condition_disease_severity))continue;
 if(a.condition_has_airport&&!c.air||a.condition_has_port&&!c.sea)continue;
 if(a.condition_action_taken&&!q.actions.includes(a.condition_action_taken)||a.condition_action_not_taken&&q.actions.includes(a.condition_action_not_taken))continue;
 if(a.condition_tech_researched&&!s.owned[prefix(a.condition_tech_researched)]||a.condition_tech_not_researched&&s.owned[prefix(a.condition_tech_not_researched)])continue;
 q.eligibleDays[a.id]=(q.eligibleDays[a.id]||0)+1;const chance=Math.min(1,num(a.condition_random)*(a.random_increase_flag?1+q.eligibleDays[a.id]*.05:1));if(random(s)>=chance)continue;
 q.actions.push(a.id);q.inf+=num(a.change_local_infectiousness);q.sev+=num(a.change_local_severity);q.let+=num(a.change_local_lethality);q.order+=num(a.change_public_order);q.research+=num(a.change_research_allocation);q.corpse+=num(a.change_corpse_transmission);
 for(const [key,target]of [['air','airC'],['sea','seaC'],['land','landC']])if(num(a['change_'+key+'_borders']))c[target]=num(a['change_'+key+'_borders'])<0;
 if(num(a.change_allow_gov_action)<0)q.allow=false;
 if(a.news_flag){const label=L.actions[D.government.indexOf(a)];s.responseReports.push({day:s.day,agency:c.n,title:label,detail:'当地措施已改变传播、交通或研究投入。'});s.responseReports=s.responseReports.slice(-80);if(c.i===s.motherCountry||num(a.news_priority)>1)root.addNews(s,c.n+' · '+label);}
 }
 }}
function rate(s,c,e,incoming=0){const q=c.demonLocal,living=Math.max(1e-9,c.pop-c.dead),healthy=Math.max(0,living-c.inf),urban=Math.max(.25,Math.min(.9,.3+c.w*.13+c.air*.08));
 const climate=c.cl==='cold'?e.cold:c.cl==='hot'?e.hot:c.cl==='arid'?e.arid:e.humid;
 const environment=(urban*e.urban+(1-urban)*e.rural)*Math.max(.1,climate)*(c.w>=2?e.wealthy:e.poverty);
 const beta=(num(D.global.global_infectiousness_bottom_value)+Math.max(0,e.inf+q.inf)*num(D.global.global_infectiousness_top_multipler))*.12*environment*Math.pow(1.06,nodes.filter(n=>s.owned[n.id]&&n.cat==='tra').length)/Math.max(.25,q.order);
 const infect=healthy*(1-Math.exp(-(c.inf*beta+incoming+(has(s,'Ghoul')?c.dead*Math.max(0,q.corpse)*.00001:0))/living));
 const fatal=Math.max(0,e.let+q.let)*num(D.global.global_lethality_top_multipler)*.01;
 const recovery=.0008*Math.pow(.65,e.symptomCount),exit=c.inf*(1-Math.exp(-fatal-recovery));
 return {newCases:infect,deaths:exit*fatal/(fatal+recovery),recovered:exit*recovery/(fatal+recovery),beta,recovery,fatal};
}
function researchRate(s, e=effects(s)) {
 const staff = root.GameResearch.capacity(s);
 const allocation = s.cs.reduce((sum,c) => sum + c.pop * (.1 + Math.max(0,c.demonLocal.research))
   * Math.max(0,Math.min(1,c.demonLocal.order)), 0) / s.totalPop;
 const pace = s.demon.campaignPacing ? pacing[s.diff].research : 1;
 return pace * (.12 + Math.max(0,e.sev)*.004) * (s.rules.cureMul/1.68) * staff
   * (.5+allocation) * e.researchFactor / Math.max(1,1+e.inefficiency) / Math.max(.1,e.requirement);
}
function incoming(s,c,e){const weight=k=>Math.max(1,s.cs.reduce((n,x)=>n+x[k],0)),travel=k=>s.cs.reduce((n,x)=>n+(!x[k+'C']?x.inf/Math.max(1e-9,x.pop-x.dead)*x[k]:0),0)/weight(k);const land=c.nb.filter(i=>s.cs[i]&&!s.cs[i].landC).reduce((a,i)=>a+s.cs[i].inf/Math.max(1e-9,s.cs[i].pop-s.cs[i].dead),0)/Math.max(1,c.nb.length);return ((!c.airC?travel('air')*c.air*Math.max(0,e.air)*.00002:0)+(!c.seaC?travel('sea')*c.sea*Math.max(0,e.sea)*.00002:0)+(!c.landC?land*Math.max(0,e.land)*.00004:0))*c.pop;}
function snapshot(s,c){const e=effects(s),r=rate(s,c,e,incoming(s,c,e));return {dailyNew:r.newCases,dailyDeaths:r.deaths,dailyRecovered:r.recovered,netDaily:r.newCases-r.deaths-r.recovered,components:[{id:'air',daily:r.newCases}]};}
function step(s){s.day++;let e=effects(s);totals(s);
 if(!s.cureOn&&(Math.max(0,e.sev)>0&&s.inf>1000||s.inf/s.totalPop>.01)){s.cureOn=true;root.addNews(s,'研究人员发现异常宿主，驱魔解药研发启动。');}
 government(s,e);const old=s.cs.map(c=>({inf:c.inf,share:c.inf/Math.max(1e-9,c.pop-c.dead),air:c.airC,sea:c.seaC,land:c.landC}));
 const air=s.cs.reduce((a,c,i)=>a+(!old[i].air?old[i].share*c.air:0),0)/Math.max(1,s.cs.reduce((a,c)=>a+c.air,0));
 const sea=s.cs.reduce((a,c,i)=>a+(!old[i].sea?old[i].share*c.sea:0),0)/Math.max(1,s.cs.reduce((a,c)=>a+c.sea,0));
 for(const c of s.cs){const land=c.nb.filter(i=>old[i]&&!old[i].land).reduce((a,i)=>a+old[i].share,0)/Math.max(1,c.nb.length);
 const pressure=(!c.airC?air*c.air*Math.max(0,e.air)*.00002:0)+(!c.seaC?sea*c.sea*Math.max(0,e.sea)*.00002:0)+(!c.landC?land*Math.max(0,e.land)*.00004:0);
 const r=rate(s,c,e,pressure*c.pop);c.inf=Math.max(0,c.inf+r.newCases-r.deaths-r.recovered);c.dead=Math.min(c.pop,c.dead+r.deaths);c.demonLocal.newCases=r.newCases;c.demonLocal.recovered=r.recovered;c.uniqueInfected=Math.max(c.uniqueInfected,c.inf+c.dead);
 if(c.inf>=1&&!c.everInf){c.everInf=true;c.firstCaseAt=s.day;}if(s.cureOn&&c.inf>=100){c.reportedAt=c.reportedAt??s.day;c.responseLevel=1;}
 if(r.newCases>=1)s.localTransmissionEvents.push({pathway:'air',country:c.i});
 }
 totals(s);
 const income = s.demon.campaignPacing ? pacing[s.diff].income : 1;
 const expansion = num(D.global.infected_points_pot_change)*Math.log2(1+s.uniqueInfected)
   + Math.max(0,s.ctryCount-1)*1.2 + 60*s.dead/s.totalPop;
 const earned = Math.floor(income * expansion);
 const reward = Math.max(0, earned - s.demon.earned);
 s.demon.earned += reward;
 root.creditDna(s,reward);
 s.dnaBubbleReserve += reward*.3;
 if(e.mutation>0&&random(s)<Math.min(.3,e.mutation*.002)){const available=nodes.filter(n=>n.cat==='sym'&&!s.owned[n.id]&&root.nodeUnlocked(s,n)&&!lock(s,n)&&!(s.demon.wards&&(pacts[n.originalName]||finishers[n.originalName])));if(available.length){const n=available[Math.floor(random(s)*available.length)];s.owned[n.id]=1;root.addNews(s,'宿主出现了新的变化：'+n.n+'。');}}
 e=effects(s);s.cureRate=s.cureOn?researchRate(s,e):0;s.demon.work+=s.cureRate*Math.max(.1,e.requirement);s.cure=Math.min(100,s.demon.work/Math.max(.1,e.requirement));events(s);
 const healthy=Math.max(0,s.totalPop-s.inf-s.dead);
 if(s.cure>=100)root.endGame(s,false,'驱魔解药完成，恶魔失去宿主。','驱魔完成');
 else if(s.totalPop-s.dead<1){s.demon.ending=s.demon.events.includes('Win')?'hatred':s.demon.events.includes('Win Pain')?'pain':'extinction';root.endGame(s,true,'人类已经灭绝。','恶魔获胜');}
 else if(s.inf<1e-6)root.endGame(s,false,'恶魔失去全部宿主，无法继续链接。','链接消退');
 else resolveWard(s);
}
function tick(s,dt){s.demon.remainder+=dt;while(s.demon.remainder+1e-9>=1&&!s.over){s.demon.remainder=Math.max(0,s.demon.remainder-1);step(s);}}
function lock(s,n){return !!pactLock(s,n)||n.req.some(id=>!s.owned[id])||(n.reqAny.length&&!n.reqAny.some(id=>s.owned[id]));}
function evolve(s,n){
 const w=s.demon.wards;
 if(w&&pacts[n?.originalName]){
  w.pact=n.originalName;
  root.addNews(s,'驱魔者布下了三道圣印。地图上能看到下一道需要多少 DNA。',false);
 }
 const e=effects(s);s.cure=Math.min(100,s.demon.work/Math.max(.1,e.requirement));s.cureRate=s.cureOn?researchRate(s,e):0;events(s,true);}
function serialize(s){return JSON.stringify({version:1,state:s},(k,v)=>['bubbles','routeEvents','localTransmissionEvents'].includes(k)?[]:k==='el'?undefined:v);}
function effectText(n){const names={infectiousness:'传染',severity:'严重性',lethality:'致死',land_transmission:'陆路',air_transmission:'航空',sea_transmission:'海路',urban:'城市',rural:'乡村',hot:'耐热',cold:'耐寒',humid:'湿润',arid:'干燥',wealthy:'富裕地区',poverty:'贫困地区',mutation:'突变',cure_base_multiplier:'研究工作量',research_inefficiency_multiplier:'研究阻力'};const values=Object.entries(n.raw).filter(([k,v])=>k.startsWith('change_to_')&&num(v)).map(([k,v])=>(names[k.slice(10)]||k.slice(10))+' '+(v>0?'+':'')+v);return values.join(' · ')+'；'+({tra:'传播立即生效',sym:'康复降低、致死提高',abi:'研发速度降低6%（叠乘）'}[n.cat]);}
function restore(raw){
 const saved=JSON.parse(raw),s=saved?.state,finite=x=>Number.isFinite(x)&&x>=0,d=s?.demon;
 if(saved?.version!==1||!s||s.pid!=='demon'||s.scenario!=='demon'||d?.version!==1||!root.DIFFICULTIES[s.diff]||!s.owned||!s.cs||s.cs.length!==root.MAPDATA.countries.length||!['day','dna','dnaEarned','totalPop','cure','dnaBubbleReserve'].every(k=>finite(s[k]))||s.cure>100||!Number.isInteger(d.rng)||d.rng<0||d.rng>4294967295||!finite(d.work)||!finite(d.earned)||!finite(d.remainder)||d.remainder>=1||!Array.isArray(d.events)||new Set(d.events).size!==d.events.length||!d.events.every(id=>D.events.some(e=>e.attrs.Name===id))||!Array.isArray(d.eventLog)||!d.eventEffects||Object.entries(d.eventEffects).some(([k,v])=>!['globalInfectiousnessMax','globalSeverityMax','globalLethalityMax','researchInefficiencyMultiplier'].includes(k)||!Number.isFinite(v))||Object.keys(s.owned).some(id=>!nodes.some(n=>n.id===id))||!s.cs.every((c,i)=>{const q=c.demonLocal;return c.i===i&&c.n===root.MAPDATA.countries[i].n&&c.pop===root.MAPDATA.countries[i].pop&&['pop','inf','dead','uniqueInfected'].every(k=>finite(c[k]))&&c.inf+c.dead<=c.pop+1e-4&&q&&['inf','sev','let','order','research','corpse','newCases'].every(k=>Number.isFinite(q[k]))&&typeof q.allow==='boolean'&&Array.isArray(q.actions)&&q.actions.every(id=>D.government.some(a=>a.id===id))&&q.eligibleDays&&Object.values(q.eligibleDays).every(finite);}))throw Error('恶魔场景存档损坏或版本不兼容');
 if(d.wards!==undefined){
  const w=d.wards;
  if(s.diff!=='hard'||!w)throw Error('恶魔圣印存档损坏');
  const layoutValid=Array.isArray(w.strength)&&w.strength.length===gates.length
    &&w.strength.every(v=>Number.isInteger(v)&&v>=0&&v<=12);
  const progressValid=Number.isInteger(w.cleared)&&w.cleared>=0&&w.cleared<=gates.length
    &&typeof w.waived==='boolean'&&(w.due===null||Number.isInteger(w.due)&&w.due>=0);
  const pactValid=(w.pact===null ? w.cleared===0&&!w.waived&&w.due===null : Object.hasOwn(pacts,w.pact))
    &&Object.keys(pacts).every(name=>has(s,name)===(name===w.pact));
  if(!layoutValid||!progressValid||!pactValid)throw Error('恶魔圣印存档损坏');
 }
 s.p=root.PATHOGENS.demon;s.rules=root.savedCampaignRules(s);s.bubbles=[];s.routeEvents=[];s.localTransmissionEvents=[];s.speed=s.over?0:1;totals(s);return s;
}
root.DemonGame={pactLock,pactNote,wardStatus,wardCost,effectText,KEY,nodes,byName,has,effects,stats,initialize,evaluate,events,fire,government,rate,researchRate,snapshot,tick,lock,evolve,serialize,restore};
})(typeof window==='undefined'?globalThis:window);
