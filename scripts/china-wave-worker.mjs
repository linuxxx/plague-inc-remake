import {createInterface} from 'node:readline';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
// Same unmodified scripts as the browser; no duplicate epidemiological equations.
globalThis.window=globalThis;
for(const f of ['covid-evidence','covid-vaccination-data','covid-evolution','covid-calibration','covid-china-data','covid-china-fit','covid-policy-fit','covid-china-wave','covid-isolation','covid-sim'])vm.runInThisContext(readFileSync(new URL('../'+f+'.js',import.meta.url),'utf8'));
const S=CovidSim;
const input=createInterface({input:process.stdin});
for await(const line of input){try{
 const options=JSON.parse(line);if(options.parameters){CovidChinaFit.parameters=options.parameters;CovidPolicyFit=null;}
 const s=S.create([{n:'中国',pop:CovidEvidence.china.population,hc:.62,air:0,sea:0,nb:[]}],'pathogen',0,{chapter:'winter'});
 if(options.policy)for(const [key,value] of Object.entries(options.policy))s.cs[0].manual[key]=value;
 while(s.phase==='playing')S.step(s);
 process.stdout.write(JSON.stringify({valid:S.valid(s),series:s.chinaHistory,final:{dead:s.dead,total:s.total,coverage:s.cs[0].coverage,clinical:s.cs[0].g.map(g=>({age:g.ageIndex,dead:g.d,first:g.first,pop:g.pop,vi:g.vi,vs:g.vs,v2:g.v2,vb:g.vb}))}})+'\n');
 }catch(error){process.stdout.write(JSON.stringify({error:error.stack})+'\n');}}
