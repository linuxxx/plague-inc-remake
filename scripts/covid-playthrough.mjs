import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
export function engine(){
 const G=vm.createContext({console});G.window=G;
 for(const f of ['game-research','map-data','covid-evidence','covid-vaccination-data','covid-evolution','covid-calibration','covid-china-data','covid-china-fit','covid-policy-fit','covid-china-wave','covid-isolation','covid-sim','covid-game'])vm.runInContext(readFileSync(new URL('../'+f+'.js',import.meta.url),'utf8'),G);
 vm.runInContext(readFileSync(new URL('../game.js',import.meta.url),'utf8').match(/\/\/<SIM>([\s\S]*?)\/\/<\/SIM>/)[1],G);return G;
}
export const order=['pre','indoor','pre2','aerosol2','household','household2','commute','gathering','mutation','land_routes','air_routes','sea_routes','sparse','spread2','spread3','waning','escape','escape2','escape3','fever','lung','critical','breathless','hypoxemia','resp_failure','clotting','cardiac','organ_failure','lethal1','lethal2','lethal3','shock','terminal'];
export function play({diff='normal',restoreDay=200,maxDays=1800}={}){
 const G=engine();let s=G.newGame('covid',0,diff),cursor=0,collected=0,resumed=false;
 const purchases=[],trace=[];
 for(let day=0;day<maxDays&&!s.over;day++){
  while(G.canUpgradeSystem(s))G.upgradeSystem(s);
  while(cursor<order.length){
   // Preserve the fixture's purchase list. A tier-locked card no longer
   // prevents the runner from selecting an unlocked card further down it.
   const id=order.find(id=>{const n=G.NODES.find(n=>n.id==='cv_'+id);
     return !s.owned[n.id] && G.nodeUnlocked(s,n) && n.req.every(req=>s.owned[req]);});
   if(!id)break;
   const n=G.NODES.find(n=>n.id==='cv_'+id);
   if(!G.canBuy(s,n))break;
   const before=s.dna,cost=G.nodeCost(s,n);if(!G.buyNode(s,n.id)||s.dna!==before-cost)throw Error('Illegal purchase');
   cursor++;purchases.push({day:s.day,id,cost});while(G.canUpgradeSystem(s))G.upgradeSystem(s);
  }
  G.tickSim(s,1);
  const due=G.advanceBubbleSchedule(s,1);
  for(let j=0;j<due.dna;j++){const c=G.bubbleCandidates(s)[0];if(c){const value=G.reserveDnaBubble(s,1);if(value){if(!G.popBubble(s,{t:'dna',v:value,ci:c.i}))throw Error('Invalid bubble');collected+=value;}}}
  // Same transient visual queues the renderer consumes, never disease state.
  s.localTransmissionEvents=[];s.routeEvents=[];
  if(s.day===restoreDay){const dna=s.dna,owned=JSON.stringify(s.owned);s=G.CovidGame.restore(G.CovidGame.serialize(s));if(s.dna!==dna||JSON.stringify(s.owned)!==owned)throw Error('Save lost progress');resumed=true;}
  if(day%25===0||s.over){if(!G.CovidSim.valid(s.covid))throw Error('Invalid campaign day '+s.day);trace.push({day:s.day,active:s.inf,living:s.totalPop-s.dead,dead:s.dead,countries:s.ctryCount,dna:s.dna,level:s.systemLevel});}
 }
 return {diff,win:s.win,over:s.over,day:s.day,living:s.totalPop-s.dead,active:s.inf,countries:s.ctryCount,owned:cursor,dna:s.dna,collected,resumed,purchases,trace};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)console.log(JSON.stringify(play({diff:process.argv[2]||'normal'}),null,2));
