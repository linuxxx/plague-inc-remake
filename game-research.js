/* Shared fictional cure contest. Research staff are a weighted share of each
 * country's living population, with 70% work loss while infected. */
(function(root){
 const capacity=s=>{let all=0,available=0;for(const c of s.cs){const w=.25+(c.hc||.5);all+=c.pop*w;available+=Math.max(0,c.pop-c.dead-c.inf*.7)*w;}return all?available/all:0;};
 // The catalogue is shared by every country; rebuild only if a preset replaces it.
 let catalogue, categories;
 function count(s,cat){
   if(!root.NODES)return 0;
   if(catalogue!==root.NODES){
     catalogue=root.NODES;
     categories=new Map(catalogue.map(n=>[n.id,n.cat]));
   }
   let total=0;
   for(const id of Object.keys(s.owned))if(categories.get(id)===cat)total++;
   return total;
 }
 const abilities=s=>count(s,'abi');
 function covidRate(s){const symptoms=s.covid.owned.filter(id=>root.CovidSim.nodes.find(n=>n.id===id)?.branch==='病程').length;return (.28+.025*symptoms)*(s.rules.cureMul/1.68)*capacity(s)*Math.pow(.83,abilities(s));}
 function covidTick(s){if(!s.cureOn&&(s.uniqueInfected>=10000||s.dead>=10||s.day>=90)){s.cureOn=true;root.addNews(s,'人类开始研发解药：研究人员感染、死亡和病毒能力会影响研发速度。');}s.cureRate=s.cureOn?covidRate(s):0;if(s.cureOn)s.cure=Math.min(100,s.cure+s.cureRate);}
 function classicRate(s){const st=root.stats(s),m=s.mods,wealth=s.cs.reduce((n,c)=>n+(c.w?c.pop:0),0)/s.totalPop;return root.BAL.cureBase*root.curePace(s)*(.55+wealth*1.6)*(.35+Math.min(1.4,st.sev/26))*(1+s.dead/s.totalPop*1.6)*(.65+s.inf/s.totalPop*1.3)*(1-Math.min(.7,m.drug*.45+m.harden*.55))*(1-s.cure/160)*root.researchCapacity(s);}
 root.GameResearch={capacity,count,abilities,covidRate,covidTick,classicRate};
})(typeof window==='undefined'?globalThis:window);
