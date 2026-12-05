/* One-step, non-mutating previews use the same model as the active game. */
(function(root){
'use strict';
function preview(s){let rows;
 if(s.covid){const copy=JSON.parse(JSON.stringify(s.covid));root.CovidSim.step(copy);rows=copy.cs.map(c=>({dailyNew:c.newCases,dailyRecovered:c.dailyRecovered||0,dailyDeaths:c.dailyDeaths||0}));}
 else rows=s.cs.map(c=>root.transmissionSnapshot(s,c));
 const sum=k=>rows.reduce((a,c)=>a+(c[k]||0),0);
 return {infection:sum('dailyNew'),recovery:sum('dailyRecovered'),death:sum('dailyDeaths'),research:s.covid?root.GameResearch.covidRate(s):s.demon?root.DemonGame.researchRate(s):root.GameResearch.classicRate(s),capacity:root.GameResearch.capacity(s)};
}
const fmt=n=>n>=1e8?(n/1e8).toFixed(2)+'亿':n>=1e4?(n/1e4).toFixed(2)+'万':n>=10?n.toFixed(1):n>=.01?n.toFixed(3):n>0?n.toExponential(2):'0';
function record(s,node,before){const after=preview(s);s.lastEvolutionImpact={day:s.day,id:node.id,name:node.n,before,after,cureOn:s.cureOn};if(s.cureOn)s.cureRate=after.research;}
function render(s){if(typeof document==='undefined')return;let el=document.getElementById('evolutionImpact');if(!el){el=document.createElement('div');el.id='evolutionImpact';el.style.cssText='padding:8px 12px;margin:6px 12px;border:1px solid #cf795e;border-radius:9px;background:#251f27;font-size:12px;line-height:1.6;color:#fce7db';document.getElementById('responsePressure').insertAdjacentElement('afterend',el);}
 const v=s.lastEvolutionImpact;el.hidden=!v;if(!v)return;
 const sig=v.id+'|'+v.day+'|'+JSON.stringify(v.after);if(el.dataset.signature===sig)return;el.dataset.signature=sig;
 const a=v.before,b=v.after;el.textContent='已生效 · '+v.name+'（第'+Math.floor(v.day)+'天）｜下一日预估：新增 '+fmt(a.infection)+' → '+fmt(b.infection)+'；康复 '+fmt(a.recovery)+' → '+fmt(b.recovery)+'；死亡 '+fmt(a.death)+' → '+fmt(b.death)+'｜'+(v.cureOn?'研发速度':'研发启动后速度')+' '+a.research.toFixed(4)+' → '+b.research.toFixed(4)+' 个百分点/天。病例随时间结算。';
}
root.GameEvolution={preview,record,render};
})(typeof window==='undefined'?globalThis:window);
