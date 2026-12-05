/* One-step, non-mutating previews use the same model as the active game. */
(function(root){
'use strict';
function preview(s){let rows;
 if(s.covid){const copy=JSON.parse(JSON.stringify(s.covid));root.CovidSim.step(copy);rows=copy.cs.map(c=>({dailyNew:c.newCases,dailyRecovered:c.dailyRecovered||0,dailyDeaths:c.dailyDeaths||0}));}
 else rows=s.cs.map(c=>root.transmissionSnapshot(s,c));
 const sum=k=>rows.reduce((a,c)=>a+(c[k]||0),0);
 return {infection:sum('dailyNew'),recovery:sum('dailyRecovered'),death:sum('dailyDeaths'),research:s.covid?root.GameResearch.covidRate(s):s.demon?root.DemonGame.researchRate(s):root.GameResearch.classicRate(s),capacity:root.GameResearch.capacity(s)};
}
function record(s,node,before){const after=preview(s);s.lastEvolutionImpact={day:s.day,id:node.id,name:node.n,before,after,cureOn:s.cureOn};if(s.cureOn)s.cureRate=after.research;}
function render(){
 // Keep immediate impact previews in the model for the data panel/tests, but never
 // turn an evolution into a text toast. The map animation and its sound carry feedback.
 if(typeof document==='undefined')return;
 const el=document.getElementById('evolutionImpact');
 if(el)el.remove();
}
root.GameEvolution={preview,record,render};
})(typeof window==='undefined'?globalThis:window);
