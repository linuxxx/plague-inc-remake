/* Fictional player evolution, separate from the published historical fit.
 * No node creates infections or deaths on purchase. All changes enter future
 * exposure / clinical risk flows. IDs from earlier saves remain stable. */
(function(root){
 'use strict';
 const extra=[
  ['pre2','症状前传播Ⅱ',12,'传播','隐匿传播',2,['pre'],'症状前传播贡献再乘1.3。'],
  ['pre3','症状前传播Ⅲ',22,'传播','隐匿传播',4,['pre2'],'症状前传播贡献再乘1.5。'],
  ['aerosol2','室内气溶胶Ⅱ',14,'传播','室内与聚集',2,['indoor'],'室内传播贡献×1.35；仍受通风与防护影响。'],
  ['aerosol3','室内气溶胶Ⅲ',24,'传播','室内与聚集',4,['aerosol2'],'室内传播贡献再×1.5。'],
  ['household2','家庭传播链Ⅱ',15,'传播','家庭与接触',2,['household'],'家庭接触贡献再×1.6。'],
  ['commute','通勤接触',10,'传播','室内与聚集',2,[],'办公接触贡献×1.4，社区接触贡献×1.2。'],
  ['gathering','大型聚集',18,'传播','室内与聚集',3,['commute'],'社区接触贡献再×1.6。'],
  ['land_routes','跨境陆路',12,'传播','跨地区扩散',2,[],'开放邻国传播；需要邻国存在传播来源。'],
  ['air_routes','航空传播链',20,'传播','跨地区扩散',3,['land_routes'],'开放航空输入；不会凭空感染任何国家。'],
  ['sea_routes','海运传播链',18,'传播','跨地区扩散',3,['land_routes'],'开放海港输入，可波及依赖海路的岛屿。'],
  ['sparse','低密度接触',28,'传播','跨地区扩散',4,['gathering','air_routes','sea_routes'],'虚构后期：传播接触按存活人口计算，人口减少后仍可形成传播链。'],
  ['throat','咽痛',6,'病程','上呼吸道',1,[],'传播×1.08，症状检出率增加2个百分点。'],
  ['fatigue','乏力',8,'病程','全身症状',1,[],'有症状阶段平均增加0.5天，也延长被发现的机会。'],
  ['cough2','持续咳嗽',12,'病程','上呼吸道',2,['fever'],'传播×1.2，检出率增加8个百分点，未来住院风险×1.15。'],
  ['breathless','呼吸困难',16,'病程','肺部损伤',3,['lung'],'未来住院风险×1.4。'],
  ['hypoxemia','低氧血症',20,'病程','肺部损伤',4,['breathless'],'未来危重风险×1.6，住院风险×1.2。'],
  ['resp_failure','呼吸衰竭',27,'病程','肺部损伤',4,['hypoxemia','critical'],'虚构升级：未来感染住院/危重/死亡风险下限15%/10%/4%，受保护与有症状人数约束。'],
  ['clotting','凝血异常',17,'病程','全身症状',3,['lung'],'未来住院风险×1.6，死亡风险×3，不能超过危重风险。'],
  ['cardiac','心脏损伤',25,'病程','全身症状',4,['clotting'],'虚构升级：未来住院/危重/死亡风险下限45%/30%/15%。'],
  ['organ_failure','多器官衰竭',35,'病程','终末病程（虚构）',5,['resp_failure','cardiac'],'未来住院/危重/死亡风险下限70%/60%/50%；病情仍须逐步发展。'],
  ['shock','循环衰竭',38,'病程','终末病程（虚构）',5,['organ_failure'],'未来住院/危重/死亡风险下限75%/70%/65%。'],
  ['terminal','全身衰竭',48,'病程','终末病程（虚构）',5,['shock','lethal3'],'终局虚构：有症状者的未来危重与死亡风险趋近100%；无症状者仍可康复。'],
  ['spread2','传播变异Ⅱ',26,'适应','传播变异',4,['mutation','aerosol2'],'虚构变异：后续传播系数再×1.5。'],
  ['spread3','传播变异Ⅲ',38,'适应','传播变异',5,['spread2','sparse'],'虚构变异：后续传播系数再×2；早期高致死仍可能让传播链消退。'],
  ['escape2','免疫逃逸Ⅱ',27,'适应','免疫逃逸',4,['escape','mutation'],'虚构变异：防感染保护再×0.35、防临床结局保护×0.65；康复保护平均45天。'],
  ['escape3','免疫逃逸Ⅲ',40,'适应','免疫逃逸',5,['escape2'],'虚构变异：防感染保护再×0.05、防临床结局保护×0.1；康复保护平均10天。'],
  ['lethal1','致病变异Ⅰ',23,'适应','致病变异（虚构）',3,['mutation','lung'],'未来住院/危重/死亡风险下限8%/4%/2%；必须重新感染才能获得新风险。'],
  ['lethal2','致病变异Ⅱ',30,'适应','致病变异（虚构）',4,['lethal1','critical'],'未来住院/危重/死亡风险下限28%/18%/10%。'],
  ['lethal3','致病变异Ⅲ',42,'适应','致病变异（虚构）',5,['lethal2','organ_failure'],'未来住院/危重/死亡风险下限75%/65%/55%。']
 ].map(([id,name,cost,branch,group,level,requires,desc])=>({id,name,cost,branch,group,level,requires,desc}));
 function effects(owned=[]){
  const has=id=>owned.includes(id),mul=(...pairs)=>pairs.reduce((v,[id,n])=>v*(has(id)?n:1),1);
  const floors=[['resp_failure',.15,.10,.04],['cardiac',.45,.3,.15],['organ_failure',.7,.6,.5],['shock',.75,.7,.65],['lethal1',.08,.04,.02],['lethal2',.28,.18,.1],['lethal3',.75,.65,.55],['terminal',1,1,1]];
  const risk=[0,0,0];for(const [id,...values] of floors)if(has(id))values.forEach((n,i)=>risk[i]=Math.max(risk[i],n));
  return {
   pre:mul(['pre2',1.3],['pre3',1.5]),indoor:mul(['aerosol2',1.35],['aerosol3',1.5]),
   household:has('household2')?1.6:1,work:has('commute')?1.4:1,community:mul(['commute',1.2],['gathering',1.6]),
   beta:mul(['spread2',1.5],['spread3',2],['throat',1.08],['cough2',1.2]),
   infectionProtection:mul(['escape2',.35],['escape3',.05]),clinicalProtection:mul(['escape2',.65],['escape3',.1]),
   recoveryDays:has('escape3')?10:has('escape2')?45:0,mildDays:has('fatigue')?.5:0,
   detect:(has('throat')?.02:0)+(has('cough2')?.08:0),
   hospital:mul(['cough2',1.15],['breathless',1.4],['hypoxemia',1.2],['clotting',1.6]),critical:has('hypoxemia')?1.6:1,fatal:has('clotting')?3:1,risk,
   land:has('land_routes')?1:0,air:has('air_routes')?1:0,sea:has('sea_routes')?1:0,sparse:has('sparse')
  };
 }
 const prerequisites=n=>Array.isArray(n.requires)?n.requires:n.requires?[n.requires]:[];
 root.CovidEvolution={extra,effects,prerequisites};
})(typeof window==='undefined'?globalThis:window);
