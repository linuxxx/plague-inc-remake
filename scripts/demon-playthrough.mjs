import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
export function engine(){const G=vm.createContext({console});G.window=G;for(const f of ['map-data','game-research','demon-data','demon-locale','demon-game','game-evolution-feedback'])vm.runInContext(readFileSync(new URL('../'+f+'.js',import.meta.url),'utf8'),G);vm.runInContext(readFileSync(new URL('../game.js',import.meta.url),'utf8').match(/\/\/<SIM>([\s\S]*?)\/\/<\/SIM>/)[1],G);return G;}
export const transmission=['Possession','Enhanced Possession','Supreme Possession','Head In The Clouds','Aviator','Seafaring','Naval Mind','Total Control','Additive Focus','Multiplicative Focus','Exponential Focus','Shrewd Gaze','Farsighted','Visionary Grasp'];
export const defenses=['Alter Memory','Selective Ambiguity','Selective Amnesia','Sins','Sins II','Sins III','Increased Host Understanding','Moderate Host Understanding','Total Host Understanding'];
export const routes={fear:['Fear','Whispers','Feeding On Fear','Flash Image','Phantoms','Hoarding Horror','Gluttony of Terror','Night-Terrors','Hell','Altered Reality','Mindless Terror'],pain:['Pain','Sensitive','Headache','Painful Nostalgia','Impaired Movement','Clot','Impalement','Suffocate','Heart Break','Despair','Suicidal'],hatred:['Hatred','Hateful Brooding','Hot Temper','Malice','Adrenaline Rage','Murderous','Malicious Cunning','Ghoul','Bladed Arm','Enemy Priority','Explosive Rage']};
export function play({diff='normal',route='hatred',seed=12,origin='中国',maxDays=4000,stance='attack',reserve=false}={}){
 const G=engine();
 const start=G.MAPDATA.countries.findIndex(c=>c.n===origin);
 if(start<0)throw Error('Unknown starting region: '+origin);
 // Seed shared map rewards as well as the demon event stream in this test VM.
 let rewardSeed=seed>>>0;
 G.testRandom=()=>((rewardSeed=(Math.imul(rewardSeed,1664525)+1013904223)>>>0)/4294967296);
 vm.runInContext('Math.random=testRandom',G);
 let s=G.newGame('demon',start,diff);
 s.demon.rng=seed;
 // Fear needs to establish its own branch before buying optional travel powers.
 const requested = route === 'fear'
   ? [...transmission.slice(0,5), ...defenses, 'Demonic Influence', ...routes.fear, ...transmission]
   : [...transmission, ...defenses, 'Demonic Influence', ...routes[route]];
 if(s.demon.wards && route!=='fear'){
  const excluded={pain:stance==='control'?['Impalement']:['Suffocate','Heart Break'],hatred:stance==='control'?['Bladed Arm']:['Enemy Priority']}[route];
  for(const name of excluded){const i=requested.indexOf(name);if(i>=0)requested.splice(i,1);}
 }
 const purchases=[],trace=[],plan=[];const add=name=>{const n=G.DemonGame.byName(name);for(const id of n.req)add(G.DemonGame.nodes.find(x=>x.id===id).originalName);if(n.reqAny.length)add(G.DemonGame.nodes.find(x=>x.id===n.reqAny[0]).originalName);if(!plan.includes(name))plan.push(name);};requested.forEach(add);let resumed=false;
 for(let d=0;d<maxDays&&!s.over;d++){
  let bought=true;while(bought){while(G.canUpgradeSystem(s))G.upgradeSystem(s);bought=false;for(const name of plan){const n=G.DemonGame.byName(name);if(!s.owned[n.id]&&G.canBuy(s,n)){
    const ward=s.demon.wards;
    if(reserve&&ward?.pact&&ward.cleared<3&&s.dna-G.nodeCost(s,n)<G.DemonGame.wardCost(s,ward.pact,ward.cleared))break;
    const cost=G.nodeCost(s,n),before=s.dna;if(!G.buyNode(s,n.id)||s.dna!==before-cost)throw Error('illegal purchase');purchases.push({day:s.day,name,cost});bought=true;break;}if(!s.owned[n.id]&&G.nodeUnlocked(s,n)&&!G.DemonGame.lock(s,n))break;}}
  G.tickSim(s,1);const due=G.advanceBubbleSchedule(s,1);for(let j=0;j<due.dna;j++){const c=G.bubbleCandidates(s)[0];if(c){const v=G.reserveDnaBubble(s,1);if(v)G.popBubble(s,{t:'dna',v,ci:c.i});}}
  s.localTransmissionEvents=[];s.routeEvents=[];s.flash=[];
  if(s.day===200){s=G.DemonGame.restore(G.DemonGame.serialize(s));resumed=true;}
  if(d%50===0||s.over)trace.push({day:s.day,inf:s.inf,dead:s.dead,living:s.totalPop-s.dead,countries:s.ctryCount,cure:s.cure,dna:s.dna,owned:Object.keys(s.owned).length});
 }
 return {route,diff,origin,seed,ward:s.demon.wards,cause:s.resultTitle,win:s.win,over:s.over,day:s.day,living:s.totalPop-s.dead,countries:s.ctryCount,cure:s.cure,dna:s.dna,resumed,owned:Object.keys(s.owned).length,purchases,events:s.demon.events,trace};}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)console.log(JSON.stringify(play({route:process.argv[2]||'hatred',diff:process.argv[3]||'normal',origin:process.argv[4]||'中国',seed:Number(process.argv[5]||12),stance:process.argv[6]?.split('-')[0]||'attack',reserve:process.argv[6]?.endsWith('-reserve')}),null,2));
