import vm from 'node:vm';
import {readFile,writeFile} from 'node:fs/promises';
const source=await readFile(new URL('../game.js',import.meta.url),'utf8');
const sim=source.match(/\/\/<SIM>([\s\S]*?)\/\/<\/SIM>/)[1];
const strategy=await readFile(new URL('../strategy.js',import.meta.url),'utf8');
const map=await readFile(new URL('../map-data.js',import.meta.url),'utf8');
function run(seed,mode,start='印度',diff='normal'){
  let rng=seed>>>0;const math=Object.create(Math);math.random=()=>{rng=(Math.imul(1664525,rng)+1013904223)>>>0;return rng/4294967296;};
  const api=vm.createContext({Math:math,window:{}});vm.runInContext(map,api);api.MAPDATA=api.window.MAPDATA;
  vm.runInContext(strategy,api);vm.runInContext(sim,api);
  // Execute inside the VM so full-world simulated sessions stay fast.
  api.config={mode,start,diff};
  return vm.runInContext(`(function(){
    var idx=MAPDATA.countries.findIndex(c=>c.n===config.start);
    if(idx<0)throw Error('Unknown starting country');
    var s=newGame('bacteria',idx,config.diff), trace=[], purchases=[], lateStart=null;
    var routeOrder=['air1','wat1','heat1','cold1','air2','wat2','drug1','live1','rod1','ins1','heat2','cold2','hard1','hard2','immune1','immune2','air3','wat3','drug2','arid1','arid2','env','live2','rod2','live3','ins2','ins3'];
    var lethalOrder=['mus','joi','par','tof','cou','sne','pne','arf','ras','swe','les','nec','hem','ane','imm','fev','hea','ins','psy','com','nau','vom','dia','dys'];
    for(var step=0;step<8000&&!s.over;step++){
      while(canUpgradeSystem(s))upgradeSystem(s);
      if(config.mode==='adaptive' && s.uniqueInfected/s.totalPop<0.6){
        for(var n of NODES.slice().reverse())if(n.let && s.owned[n.id])devolveNode(s,n.id);
      }
      var order=config.mode==='idle'?[]:routeOrder.slice();
      if(config.mode==='early')order=lethalOrder.concat(routeOrder);
      if(config.mode==='adaptive')order=['air1','wat1','heat1','live1','rod1','ins1','cold1','air2','wat2','drug1','hard1','hard2','immune1','immune2','heat2','cold2','air3','wat3'];
      if(config.mode==='adaptive' && (s.uniqueInfected/s.totalPop>0.8))order=['immune1','immune2','immune3','hard1','hard2'].concat(lethalOrder,['air3','wat3','drug2','live2','live3','rod2','ins2','ins3']);
      if(config.mode==='late' && s.ctryCount===s.cs.length && s.uniqueInfected/s.totalPop>0.97)order=lethalOrder.concat(routeOrder);
      for(var id of order){
        if(s.owned[id])continue;
        var node=NODES.find(n=>n.id===id);
        var lock=nodeLockReason(s,node,nodeCost(s,node));
        if(lock && lock!=='points')continue;
        if(buyNode(s,id))purchases.push({day:Math.floor(s.day),id});
        else if(config.mode==='adaptive')break;
      }
      tickSim(s,0.5);
      if(lateStart===null && s.uniqueInfected/s.totalPop>=0.8)lateStart=s.day;
      if(!s.over){var due=advanceBubbleSchedule(s,0.5);
        for(var i=0;i<due.dna;i++){var v=reserveDnaBubble(s,Math.random()<0.25?2:1);if(v)popBubble(s,{t:'dna',v:v,ci:idx});}
        for(var i=0;i<due.bio;i++){var eligible=s.cs.filter(c=>c.inf>=1);if(eligible.length)popBubble(s,{t:'bio',ci:eligible[Math.floor(Math.random()*eligible.length)].i});}
      }
      if(step%200===0||s.over)trace.push({day:Math.round(s.day),cases:Math.round(s.inf),coverage:+(s.uniqueInfected/s.totalPop).toFixed(3),dead:+(s.dead/s.totalPop).toFixed(3),countries:s.ctryCount,cure:+s.cure.toFixed(1),dna:Math.floor(s.dna),earned:Math.floor(s.dnaEarned),level:s.systemLevel});
      s.routeEvents.length=0;s.localTransmissionEvents.length=0;
    }
    return {mode:config.mode,start:config.start,diff:config.diff,win:s.win,over:s.over,day:Math.floor(s.day),reason:s.reason,lateStart,latePurchases:purchases.filter(p=>lateStart!==null&&p.day>=lateStart),lateDnaEarned:s.lateDnaEarned,trace,purchases};
  })()`,api,{timeout:120000});
}
const modes=process.argv.slice(2);const results=[];
for(const mode of modes.length?modes:['idle','early','routes','late','adaptive']){
 const r=run(Number(process.env.SIM_SEED||42),mode,process.env.SIM_START||'印度',process.env.SIM_DIFF||'normal');results.push(r);console.log(JSON.stringify({mode:r.mode,win:r.win,over:r.over,day:r.day,reason:r.reason,latePurchases:r.latePurchases.length,last:r.trace.at(-1)}));
}
await writeFile(process.env.SIM_REPORT||'/tmp/plague-core-playthrough.json',JSON.stringify(results,null,2));
