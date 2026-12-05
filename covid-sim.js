/* COVID scenario v5: literature-constrained transmission, clinical outcomes and
 * vaccine endpoints. Remaining assumptions are enumerated in covid-evidence.js. */
(function(root){
  'use strict';
  const E=root.CovidEvidence,C=root.CovidCalibration,W=root.CovidChinaWave,I=root.CovidIsolation,X=root.CovidEvolution;
  if(!E||!C)throw new Error('新冠校准资料未加载');
  const VERSION=8, START=Date.UTC(2019,11,31), END=1104;
  const fields=['s','e','p','a','m','hWaiting1','hWaiting2','hIsolation','hCritical','hRecover','hRecover2','hRecover3','hLong1','hLong2','hLong3','c','stepdown','r','d'];
  const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
  const dayOf=date=>Math.round((Date.parse(date+'T00:00:00Z')-START)/86400000);
  const dateOf=day=>new Date(START+day*86400000).toISOString().slice(0,10);
  const milestones=[
    ['2020-01-23','应急响应','历史背景：武汉离汉通道关闭。各地区的模拟措施仍由本地通报与医疗压力决定。'],
    ['2020-01-29','停课不停学','教育部介绍延期开学与线上教学；场景中的停课会减少校园接触，也会积累教育损失。'],
    ['2020-02-11','健康码阶段','游戏从此日开放中国地区的健康码模拟；各地实际启用日期与规则不同。风险颜色不等于感染检测。'],
    ['2020-03-03','防护用品短缺','WHO 警告需求、抢购和囤积造成防护用品短缺。游戏中的实际缺货由需求和库存决定。'],
    ['2020-03-11','大流行','WHO 将 COVID-19 描述为大流行。模拟疫情规模取决于本局传播。'],
    ['2020-12-15','接种数据起点','已收录的中国历史累计接种剂次从此日开始。该日之前缺少此数据源中的记录，不解释为无人接种。'],
    ['2020-12-31','疫苗附条件上市','中国首款新冠疫苗附条件上市。中国接种供给改由历史累计剂次约束；此前已有应急接种。'],
    ['2021-06-01','Delta 阶段','游戏切换到 Delta 阶段参数；这是时间简化，不是所有国家的实际流行起始日。'],
    ['2021-12-01','Omicron 阶段','游戏采用较短潜伏期、免疫保护下降与较低个体重症风险的组合；大量感染仍可能挤兑医疗。'],
    ['2022-11-11','二十条措施','中国防控措施优化。历史参考传播参数进入第二阶段；玩家传播基值保持不变，社会响应随日期自动调整。'],
    ['2022-12-07','防控措施调整','中国新十条发布。模拟中取消中国地区一般场所验码与普遍停课，轻症以居家照护为主。'],
    ['2023-01-06','出院标准调整','十版诊疗方案不再要求出院核酸结果。年末模型的普通住院周转在随后按拟合过渡期逐步调整；倍率为拟合假设，不能解释为政策独立疗效。'],
    ['2023-01-08','乙类乙管','中国新冠感染实施乙类乙管。纪事史料窗口止于此，年末资料覆盖至2月6日；游戏继续推演，疫情不会按日期自动结束。']
  ].map(([date,title,text])=>({day:dayOf(date),date,title,text}));
  const nodes=[
    {id:'pre',name:'症状前传播',cost:8,branch:'传播',desc:'既有症状前传播贡献增加 12%；不会生成病例。'},
    {id:'indoor',name:'室内聚集',cost:12,branch:'传播',desc:'室内接触场景贡献增加 12%，通风仍然有效。'},
    {id:'silent',name:'无症状传播',cost:15,branch:'传播',desc:'无症状比例增加 8 个百分点；有症状人数可能减少。'},
    {id:'household',name:'家庭传播链',cost:16,branch:'传播',desc:'家庭接触贡献增加 15%；隔离配送与分室仍可降低风险。'},
    {id:'fever',name:'发热与干咳',cost:10,branch:'病程',desc:'症状被发现的概率增加，医疗需求增加 8%；防控也会提前。'},
    {id:'lung',name:'肺炎进展',cost:21,requires:'fever',branch:'病程',desc:'有症状病例的住院转归增加 15%；不会把全部感染者变成重症。'},
    {id:'critical',name:'重症进展',cost:27,requires:'lung',branch:'病程',desc:'住院病例转入危重的比例增加 12%，受床位与疫苗影响。'},
    {id:'mutation',name:'传播变异Ⅰ',cost:24,branch:'适应',desc:'游戏变异：后续传播系数增加15%，疫苗防感染保护乘以0.95；不更改历史流行株或已有病程。'},
    {id:'persistence',name:'传播持续',cost:18,branch:'适应',desc:'有症状传播阶段的模型平均停留时间增加 1 天。'},
    {id:'waning',name:'保护衰减',cost:25,branch:'适应',desc:'康复保护流失速度增加 15%；不立刻改变已有病例。'},
    {id:'escape',name:'免疫逃逸Ⅰ',cost:29,requires:'waning',branch:'适应',desc:'疫苗防感染效果乘以 0.9；防重症效果保持不变。'}
  ];
  nodes.push(...X.extra);
  const policies=[
    {id:'masks',name:'口罩倡议',cost:.11,desc:'以孟加拉集群试验 aPR 0.91 为项目参考；受供应与执行率限制，不是单只口罩过滤率。'},
    {id:'ventilation',name:'学校通风改造',cost:.16,desc:'采用学校观察研究 RR 0.61 的场景迁移，仅作用于仍开放的学校。'},
    {id:'testing',name:'检测与接触追踪',cost:.22,desc:'检测、追踪和隔离联动；参考深圳队列隔离延迟由 4.6 缩短至 2.7 天，不即时清除病例。'},
    {id:'isolation',name:'居家隔离',cost:.16,desc:'检出者减少外出；家庭内传播仍然存在。'},
    {id:'schools',name:'学校及高校停课',cost:.12,desc:'参考首波 41 国模型的联合教育关闭：R 下降 38%（区间 16%—54%）。'},
    {id:'remote',name:'居家办公',cost:.14,desc:'减少办公接触、影响产出；单项 20% 总接触修正仍为情景假设，不能冒充已识别的独立因果效果。'},
    {id:'distancing',name:'综合接触限制',cost:.32,desc:'参考武汉每日接触 14.6→2.0；覆盖停课与办公的重复效果，不额外乘上这两项折扣。'},
    {id:'codes',name:'健康码查验',cost:.12,desc:'仅中国历史阶段生效；与检测、隔离联动实现追踪，不再凭空给予独立 12% 传播折扣。'},
    {id:'ration',name:'口罩限购与保供',cost:.1,desc:'减少囤积，优先医护；仍需要真实口罩产量。'},
    {id:'support',name:'隔离配送与网课',cost:.2,desc:'帮助隔离家庭，缓解教育与生活负担。'},
    {id:'vaccination',name:'疫苗接种',cost:.25,desc:'中国供给由实测累计剂次约束；CoronaVac 间隔 28 天 / BNT162b2 21 天，保护按剂次、株与接种后时间计算。'},
    {id:'booster',name:'加强接种',cost:.18,desc:'2021-10 起开放，完成基础接种 180 天后可加强，14 天生效。'}
  ];
  function group(pop){return {hIsolation:0,pop,s:pop,e:0,p:0,a:0,m:0,h:0,hWaiting1:0,hWaiting2:0,wCritical1:0,wCritical2:0,wFatal1:0,wFatal2:0,hCritical:0,hRecover:0,hRecover2:0,hRecover3:0,hLong1:0,hLong2:0,hLong3:0,stepdown:0,c:0,r:0,d:0,first:0,v1:0,v2:0,vb:0,vi:0,vh:0,vs:0,vd:0,vax:[]};}
  function create(map,role='pathogen',origin,options={}){
    const cs=map.map((input,i)=>{const x={...input};if(x.n==='中国'&&x.pop>1e8)x.pop=E.china.population;const older=x.n==='中国'?E.china.olderShare:.16;return {id:i,name:x.n,pop:x.pop,health:x.hc||.5,air:x.air||0,sea:x.sea||0,nb:x.nb||[],china:x.n==='中国',
      g:options.chapter==='winter'&&x.n==='中国'?[.813,.1616,.0254].map((share,ageIndex)=>({...group(x.pop*share),ageIndex})):[group(x.pop*(1-older)),group(x.pop*older)],reported:0,reportQueue:[0,0,0,0,0,0],detected:0,active:0,total:0,dead:0,newCases:0,
      stock:x.pop*.25,production:x.pop*.035,maskSupply:1,medicalPPE:1,shortageDays:0,panic:0,shortage:false,
      beds:x.pop*(.0005+.0015*(x.hc||.5)),icu:x.pop*(.00005+.00015*(x.hc||.5)),overload:0,
      economy:100,education:100,trust:85,pol:{},manual:{},red:0,yellow:0,falseFlags:0,
      vaccinated:0,coverage:0,severeProtection:0,iso:0,schoolDays:0,remoteDays:0,routes:{household:0,school:0,work:0,community:0},
      transmission:{air:0,close:0,surface:0},recent:[],capacityLevel:0,productionLevel:0,
      vaccineProduct:x.n==='中国'?(options.vaccineProduct==='bnt162b2'?'bnt162b2':'coronavac'):'bnt162b2',vaccineSupply:0,dosesToday:0,dosesGiven:0,rEffective:E.value('earlyR'),policyEvidence:{}};});
    const index=Number.isInteger(origin)&&cs[origin]?origin:Math.max(0,cs.findIndex(c=>c.china));
    const s={version:VERSION,day:0,role:role==='response'?'response':'pathogen',origin:index,selected:index,cs,phase:'playing',
      chapter:'chronicle',startDay:0,endDay:END,points:20,budget:100,owned:[],earned:0,news:[],events:[],history:[],total:0,first:0,dead:0,active:36,pop:cs.reduce((a,c)=>a+c.pop,0),
      vaccineReady:false,variant:'早期株',speed:0,peak:0,peakHospital:0,ever:1,policyChanges:0};
    const g=cs[index].g[0];g.s-=36;g.e=25;g.p=8;g.m=3;g.first=36;cs[index].total=36;cs[index].active=36;
    if(options.chapter==='winter'&&W)W.initialize(s);
    s.openEnded=!!options.openEnded;s.gameplay=!!options.gameplay;
    if(s.gameplay){
      for(const c of cs){for(const g of c.g){g.s+=g.e+g.p+g.a+g.m;g.e=g.p=g.a=g.m=0;g.first=0;}c.total=c.active=0;}
      const originCountry=cs[index];for(const g of originCountry.g){g.e=36*g.pop/originCountry.pop;g.s-=g.e;g.first=g.e;}
      originCountry.total=originCountry.active=36;s.evolutionResearch=0;s.waveChanged=true;
      for(const c of cs){c.coverage=c.vaccinated=c.severeProtection=0;for(const g of c.g){for(const k of ['vi','vh','vs','vd','v1','v2','vb'])g[k]=0;g.vax=[];}}
    }for(const c of cs)I.initialize(c,s.day);
    addNews(s,s.gameplay?'玩家挑战开始 · 36例':'文献校准版开始',s.gameplay?'本局采用进化与解药竞速规则；传播、症状、能力购买后立即影响下一日结算。没有接种流程，历史资料作为独立参考。':'R₀、潜伏期、临床结局和疫苗端点采用列明的研究；中国接种供给接入历史剂次。跨地区迁移和未识别参数仍是情景假设，可在校准面板核对。');
    s.variant=stage(s).name;aggregate(s);return s;
  }
  function addNews(s,title,text){s.news.unshift({day:s.day,title,text});s.news=s.news.slice(0,100);}
  function buy(s,id){
    const n=nodes.find(n=>n.id===id);
    if(!n||s.phase!=='playing'||s.role!=='pathogen'||s.owned.includes(id)||s.points<n.cost||X.prerequisites(n).some(id=>!s.owned.includes(id)))return false;
    s.waveChanged=true;s.points-=n.cost;s.owned.push(id);addNews(s,'策略生效：'+n.name,'游戏修正：'+n.desc);return true;
  }
  function setPolicy(s,index,id,value){
    const c=s.cs[index];if(s.role!=='response'||s.phase!=='playing'||index!==s.origin||!c||!policies.some(p=>p.id===id))return false;
    c.manual[id]=value===null?null:!!value;s.policyChanges++;s.waveChanged=true;return true;
  }
  function invest(s,index,id){
    const c=s.cs[index];if(!c||index!==s.origin||s.role!=='response'||s.phase!=='playing')return false;
    if(id==='factory'&&c.productionLevel<4&&s.budget>=18){s.budget-=18;c.productionLevel++;c.production+=c.pop*.13;}
    else if(id==='hospital'&&c.capacityLevel<4&&s.budget>=24){s.budget-=24;c.capacityLevel++;c.beds*=1.45;c.icu*=1.45;}
    else return false;
    s.waveChanged=true;addNews(s,c.name+'：'+(id==='factory'?'口罩产线扩建':'医疗容量扩建'),'扩建已投入运行。成本为游戏预算点，非实际货币。');return true;
  }
  function stage(s){
    const v=s.chapter==='winter'&&W?W.phenotype(s.gameplay?s.startDay:s.day):C.phenotype(s.day>=dayOf('2021-12-01')?'omicron':s.day>=dayOf('2021-06-01')?'delta':'early');
    if(s.gameplay){v.beta*=.4;v.r0*=.4;}
    const ex=X.effects(s.owned);v.beta*=ex.beta;v.r0*=ex.beta;v.preWeight*=ex.pre;
    if(s.gameplay){const tra=nodes.filter(n=>n.branch==='传播'&&s.owned.includes(n.id)).length,sym=nodes.filter(n=>n.branch==='病程'&&s.owned.includes(n.id)).length;v.beta*=Math.pow(1.12,tra);v.r0*=Math.pow(1.12,tra);v.asymDays*=1+.04*sym;v.mildDays*=1+.06*sym;}
    return s.owned.includes('mutation')?{...v,beta:v.beta*1.15,r0:v.r0*1.15,name:v.name+' · 玩家变异'}:v;
  }
  // National rules describe different populations. These do not supply patient
  // Ct trajectories; no fixed day silently recovers or discharges a patient.
  function isolationPolicy(day,china=true){
    if(!china)return {mode:'proxy',label:'隔离／减少接触（背景模型）',caseRule:'其他地区使用背景响应假设。',contactRule:'未逐国还原隔离法规。',source:null};
    if(day>=dayOf('2023-01-08'))return {mode:'selfCare',label:'居家自我照护／减少接触',caseRule:'乙类乙管：不再实施感染者强制隔离；轻症居家照护，病情加重及时就诊。',contactRule:'不再判定密切接触者。',source:'https://wjw.beijing.gov.cn/xwzx_20031/szyw2022/202212/t20221227_2884854.html'};
    if(day>=dayOf('2022-12-07'))return {mode:'home',label:'居家隔离（符合条件者）',caseRule:'无症状、轻型且具备居家条件者一般居家隔离；第6、7天连续核酸Ct≥35可解除，病情加重及时转医院。不是第7天自动康复。',contactRule:'具备条件的密接5天居家隔离，第5天核酸阴性解除；可自愿集中隔离。',source:'https://www.beijing.gov.cn/zhengce/zhengcefagui/202212/t20221207_2872301.html'};
    if(day>=dayOf('2022-03-15'))return {mode:'central',label:'集中隔离管理（轻型）',caseRule:'轻型病例集中隔离管理；普通型、重型、危重型及高危病例定点医院治疗。病情加重及时转诊。',contactRule:day>=dayOf('2022-11-11')?'密接5天集中隔离＋3天居家隔离；不是感染者统一8天病程。':day>=dayOf('2022-06-28')?'密接7天集中隔离＋3天居家健康监测；10天是分阶段管理，不是7天未愈自动延长。':'密接规则随时期变化，不能套用后来的7＋3。',source:day>=dayOf('2022-11-11')?'https://www.nhc.gov.cn/xcs/zhengcwj/202211/c95de5f0be9b4e49b99517385aa662a0.shtml':'https://www.beijing.gov.cn/ywdt/gzdt/202203/t20220317_2632474.html'};
    return {mode:'early',label:'隔离与收治（早期背景）',caseRule:'早期收治与隔离规则随时期和地方变化；不套用2022年末居家隔离天数。',contactRule:'早期密接个体管理尚未逐人模拟。',source:null};
  }
  function applyPolicies(s,c){
    c.isolationMode=isolationPolicy(s.day,c.china).mode;
    const per100k=c.reported/c.pop*100000, occupancy=c.overload, late=c.china&&s.day>=dayOf('2022-12-07');
    // Hysteresis prevents alternating restrictions every day near a threshold.
    const active=per100k>1||occupancy>.7||(c.pol.testing&&per100k>.15);
    const strong=per100k>12||occupancy>1||(c.pol.schools&&per100k>3);
    const auto={masks:active,ventilation:active,testing:active,isolation:active,schools:strong&&!late,remote:strong&&!late,distancing:strong&&!late,
      codes:c.china&&active,ration:c.shortageDays>3,support:strong,vaccination:s.vaccineReady,booster:s.day>=dayOf('2021-10-01')};
    if(s.chapter==='winter'&&c.china)Object.assign(auto,W.policy(s.day));
    for(const p of policies){c.pol[p.id]=c.manual[p.id]==null?auto[p.id]:c.manual[p.id];}
    if(!c.china||s.day<dayOf('2020-02-11')||s.day>=dayOf('2022-12-07'))c.pol.codes=false;
    if(!s.vaccineReady)c.pol.vaccination=false;
    if(s.day<dayOf('2021-10-01'))c.pol.booster=false;
    if(late&&c.manual.schools==null)c.pol.schools=false;
    if(s.role==='response'&&c.id===s.origin&&s.budget<=0){c.pol.support=false;c.pol.testing=false;c.pol.vaccination=false;c.pol.booster=false;}
  }
  function supplies(s,c){
    const pol=c.pol;
    if(c.reported/c.pop>0.00001)c.panic=clamp(c.panic+.08);
    else c.panic*=.97;
    const demand=c.pop*((pol.masks?.38:.015)+c.panic*(pol.ration?.035:.32));
    const medical=c.pop*.012;
    c.stock=Math.min(c.pop*3,c.stock+c.production);
    const used=Math.min(c.stock,demand+medical);
    // Prioritising healthcare is distinct from the public retail supply.
    const medUsed=pol.ration?Math.min(used,medical):used*medical/(medical+demand);
    c.medicalPPE=clamp(medUsed/medical);c.maskSupply=clamp((used-medUsed)/Math.max(1,demand));c.stock-=used;
    c.shortage=c.maskSupply<.65;
    if(c.shortage){c.shortageDays++;if(c.shortageDays===1&&(c.china||c.id===s.selected))addNews(s,c.name+'：口罩被抢光了','零售需求超过供应。限购减少囤积，扩产增加供给；仅宣布戴口罩不能凭空补充库存。');}
    if(c.shortageDays>14)c.production=Math.min(c.pop*.7,c.production+c.pop*.008);
    if(pol.schools)c.schoolDays++;
    if(pol.remote)c.remoteDays++;
    const pressure=(pol.schools?.05:0)+(pol.remote?.065:0)+(pol.codes?.025:0)+c.active/c.pop*.6;
    c.economy=clamp(c.economy+.045-pressure+(pol.support?.025:0),20,100);
    c.education=clamp(c.education+(pol.schools?(pol.support?-.025:-.08):.07),0,100);
    c.trust=clamp(c.trust+(pol.support?.025:0)-(c.shortage?.03:0)-(pol.codes?.012:0)+.008,30,95);
  }
  function vaccine(s,c){if(s.gameplay){c.pol.vaccination=c.pol.booster=false;c.coverage=c.vaccinated=c.severeProtection=c.dosesToday=0;for(const g of c.g)g.vi=g.vh=g.vs=g.vd=0;return;}C.vaccinate(s,c,stage(s));}
  function advanceCountry(s,c,v,importForce){
    I.begin(s,c,v);
    const owned=id=>s.owned.includes(id),ex=X.effects(s.owned),pol=c.pol,effects=C.policyEffects(c),winter=s.chapter==='winter'&&c.china;
    const clinicalFlows={wardAdmissions:0,symptoms:0,asymptomatic:0,deaths:0,severe:0,symRecovered:c.isolation?.today.discharged||0};
    const detection=clamp((pol.testing?.7:.12)*(.4+c.health*.6)+(owned('fever')?.12:0)+ex.detect,0,.92);
    const infectious=c.g.reduce((sum,g)=>sum+g.p*v.preWeight*(owned('pre')?1.12:1)+g.a*v.asymRelative+g.m,0);
    const weights={...effects.weights};if(owned('household'))weights.household*=1.15;
    weights.household*=ex.household;weights.work*=ex.work;weights.community*=ex.community;
    const weightSum=Object.values(weights).reduce((a,b)=>a+b,0);
    const managed=I.forceRatio(c,{...v,preWeight:v.preWeight*(owned('pre')?1.12:1)},s.day);
    const mixingPopulation=ex.sparse?Math.max(1e-9,c.pop-c.dead):c.pop;
    const force=v.beta*infectious/mixingPopulation*managed*(winter?W.policyRatio(c,s.day):effects.combined)*weightSum*(owned('indoor')?1.12:1)*ex.indoor;
    const travel=(winter&&!s.gameplay?0:importForce)*(1-(pol.testing?.5:0))*(1-(pol.remote?.3:0));
    c.newCases=0;c.dailyRecovered=0;c.dailyDeaths=0;let newReports=0;
    const hospital=c.g.reduce((a,g)=>a+g.h,0),critical=c.g.reduce((a,g)=>a+g.c,0);
    c.overload=Math.max(hospital/c.beds,critical/c.icu);
    c.g.forEach((g,i)=>{
      const lost=ex.recoveryDays?g.r/ex.recoveryDays:(winter?(owned('waning')?g.r/240:0):g.r/240)*(owned('waning')?1.15:1)*(v.id==='omicron'?1.5:1);
      const susceptible=g.s+lost,protection=g.vi*(owned('escape')?.9:1)*(owned('mutation')?.95:1)*ex.infectionProtection;
      const hazard=(force+travel+Math.max(0,c.gameExposurePressure||0)/c.pop)*(1-protection);
      const exposed=Math.max(0,susceptible-I.susceptible(c,i,s.day))*(1-Math.exp(-hazard));
      const before={m:g.m,h:g.h+g.c-g.hIsolation};
      const first=exposed*clamp((g.pop-g.first)/Math.max(1,susceptible));g.first+=first;
      const result=C.progress(g,v,{exposed,lost,older:i>0,overload:c.overload,ppe:c.medicalPPE,owned:s.owned,infectionProtection:protection,liveRisks:s.gameplay,clinical:winter?W.clinical(g,s.day):null});
      I.afterGroup(s,c,g,i,before,result,v,hazard);
      for(const k in clinicalFlows)clinicalFlows[k]+=result[k]||0;
      c.newCases+=exposed;c.dailyRecovered+=result.recovered||0;c.dailyDeaths+=result.deaths;newReports+=winter?(result.symptoms+result.asymptomatic):(result.symptoms*detection+result.asymptomatic*(pol.testing?.18:.01));
    });
    c.gameExposurePressure=0;
    c.total+=c.newCases;c.detected=C.report(c,newReports,winter?2:effects.delay);
    c.reported=c.reported*(6/7)+c.detected;
    c.active=c.g.reduce((a,g)=>a+g.e+g.p+g.a+g.m+g.hWaiting1+g.hWaiting2+g.h+g.c,0);c.dead=c.g.reduce((a,g)=>a+g.d,0);
    if(c.china)I.summarize(c,s.day,v);else c.iso=pol.isolation?Math.min(c.active,c.reported)*effects.compliance:0;
    c.red=pol.codes?Math.min(c.pop-c.dead,c.reported*.75):0;
    c.falseFlags=pol.codes?Math.min((c.pop-c.dead)*.001,c.reported*.25+5):0;
    c.yellow=pol.codes?Math.min(c.pop-c.dead-c.red,c.reported*2+c.falseFlags):0;
    for(const key of Object.keys(weights))c.routes[key]=c.newCases*weights[key]/weightSum;
    // Route weights are explicitly retained as uncalibrated display allocations.
    c.transmission={air:c.newCases*.88,close:c.newCases*.1,surface:c.newCases*.02};
    c.rEffective=v.r0*managed*(winter?W.policyRatio(c,s.day):effects.combined)*weightSum*(owned('indoor')?1.12:1)*ex.indoor*c.g.reduce((a,g)=>a+g.s*(1-g.vi*(owned('escape')?.9:1)*(owned('mutation')?.95:1)*ex.infectionProtection),0)/mixingPopulation;
    c.policyEvidence={mask:effects.mask,contact:effects.contact,ventilation:effects.ventilation,isolationDelay:effects.delay};
    if(winter)W.record(s,c,clinicalFlows);
    c.recent.push(c.newCases);if(c.recent.length>60)c.recent.shift();
  }
  function aggregate(s){
    s.active=0;s.dead=0;s.first=0;s.total=0;s.ever=0;let hospital=0;
    for(const c of s.cs){s.active+=c.active;s.dead+=c.dead;s.total+=c.total;if(c.total>=1)s.ever++;for(const g of c.g){s.first+=g.first;hospital+=g.h+g.c;}}
    s.peak=Math.max(s.peak,s.active);s.peakHospital=Math.max(s.peakHospital,hospital);
  }
  function step(s){
    if(s.phase!=='playing')return s;
    s.day++;s.vaccineReady=s.day>=dayOf('2020-12-15');const v=stage(s);s.variant=v.name;
    for(const event of milestones){if(event.day===s.day){s.events.push(event.day);if(!s.gameplay||!event.title.includes('接种')&&!event.title.includes('疫苗'))addNews(s,event.title,event.text);}}
    const ex=X.effects(s.owned);
    const prevalence=s.cs.map(c=>c.g.reduce((a,g)=>a+g.p+g.a+g.m,0)/(ex.sparse?Math.max(1e-9,c.pop-c.dead):c.pop));
    const airWeight=s.cs.reduce((a,c)=>a+c.air,0)||1;
    const worldTravel=s.cs.reduce((a,c,i)=>a+prevalence[i]*c.air,0)/airWeight;
    for(const c of s.cs){
      applyPolicies(s,c);supplies(s,c);vaccine(s,c);
      const neighbors=c.nb.filter(i=>s.cs[i]);
      const land=neighbors.length?neighbors.reduce((a,i)=>a+prevalence[i],0)/neighbors.length:0;
      let localVariant=s.chapter==='winter'&&!c.china&&!s.gameplay?C.phenotype('omicron'):v;
      if(s.chapter==='winter'&&!c.china&&!s.gameplay&&s.owned.includes('mutation'))localVariant={...localVariant,beta:localVariant.beta*1.15,r0:localVariant.r0*1.15};
      advanceCountry(s,c,localVariant,worldTravel*(c.air*(s.gameplay?ex.air:1)+c.sea*.5*(s.gameplay?ex.sea:1))*.0003+land*.0008*(s.gameplay?ex.land:1));
    }
    aggregate(s);
    if(s.history.length>320)s.history.splice(107,s.history.length-320);
    if(s.chinaHistory?.length>473)s.chinaHistory.splice(107,s.chinaHistory.length-473);
    if(s.gameplay&&s.active>=1){const daily=s.cs.reduce((n,c)=>n+c.newCases,0);if(daily>=1)s.evolutionResearch=Math.min(160,(s.evolutionResearch||0)+Math.min(1.2,Math.log1p(daily)/5));}
    const earned=s.gameplay?Math.floor(6*Math.log2(1+s.first/10)+Math.max(0,s.ever-1)*1.2+220*s.dead/s.pop+(s.evolutionResearch||0)):Math.floor(9*Math.log2(1+s.first/5000));
    s.points+=Math.max(0,earned-s.earned);s.earned=Math.max(s.earned,earned);
    const target=s.cs[s.origin];
    if(s.role==='response'){
      // Budget is charged only for the home region. Other countries remain autonomous.
      const cost=policies.reduce((a,p)=>a+(target.pol[p.id]?p.cost:0),0);
      s.budget=clamp(s.budget+1.3*target.economy/100-cost,0,180);
    }
    if(s.day%7===0||s.day===1)s.history.push({day:s.day,active:s.active,dead:s.dead,newCases:s.cs.reduce((a,c)=>a+c.newCases,0),hospital:s.cs.reduce((a,c)=>a+c.g.reduce((b,g)=>b+g.h+g.c,0),0)});
    if(!s.openEnded&&s.day>=(s.endDay||END)){s.phase='ended';s.speed=0;addNews(s,'场景结算','历史时间窗结束。查看传播、医疗、接种和社会影响；这不表示现实疫情已终结。');}
    return s;
  }
  function migrate(s){
    if(s?.version===5){s.version=6;s.waveChanged=true;for(const c of s.cs||[]){for(const g of c.g||[])g.hIsolation=0;I.initialize(c,s.day);}}
    if(s?.version===6){s.version=7;s.gameplay=true;s.evolutionResearch=0;s.waveChanged=true;}
    if(s?.version===7){s.version=8;for(const c of s.cs||[])if(s.gameplay){c.coverage=c.vaccinated=c.severeProtection=0;for(const g of c.g){g.vi=g.vh=g.vs=g.vd=g.v1=g.v2=g.vb=0;g.vax=[];}}}
    return s;
  }
  function valid(s){
    if(s?.gameplay!==undefined&&typeof s.gameplay!=='boolean')return false;
    if(s?.gameplay&&(!Number.isFinite(s.evolutionResearch)||s.evolutionResearch<0))return false;
    if(!s||s.version!==VERSION||!Array.isArray(s.cs)||!s.cs.length||!Number.isInteger(s.day)||s.day<0||(!s.openEnded&&s.day>(s.endDay||END))||!['pathogen','response'].includes(s.role)||!['playing','ended'].includes(s.phase))return false;
    if(!['chronicle','winter'].includes(s.chapter)||s.startDay!==(s.chapter==='winter'?dayOf('2022-10-22'):0)||s.endDay!==(s.chapter==='winter'?dayOf('2023-02-06'):END)||s.day<s.startDay)return false;
    if(s.chapter==='winter'&&(!Array.isArray(s.chinaHistory)||!s.chinaHistory.every(h=>h&&Object.values(h).every(Number.isFinite))||!s.cs.filter(c=>c?.china).every(c=>Array.isArray(c.antigenOnsets)&&c.antigenOnsets.length<=80&&c.antigenOnsets.every(n=>Number.isFinite(n)&&n>=0)&&c.wave&&Object.values(c.wave).every(n=>Number.isFinite(n)&&n>=0))))return false;
    if(!Number.isInteger(s.origin)||!Number.isInteger(s.selected)||!s.cs[s.origin]||!s.cs[s.selected]||!Array.isArray(s.owned)||!Array.isArray(s.history)||!Array.isArray(s.news)||!Array.isArray(s.events))return false;
    if(!s.owned.every(id=>nodes.some(n=>n.id===id))||!s.news.every(n=>n&&Number.isFinite(n.day)&&typeof n.title==='string'&&typeof n.text==='string')||!s.history.every(h=>h&&['day','active','dead','newCases','hospital'].every(k=>Number.isFinite(h[k])&&h[k]>=0)))return false;
    if(!['budget','points','earned','pop','peak','peakHospital'].every(k=>Number.isFinite(s[k])&&s[k]>=0))return false;
    return s.cs.every((c,index)=>c&&I.valid(c,s.day)&&c.id===index&&typeof c.name==='string'&&Number.isFinite(c.pop)&&c.pop>0&&Array.isArray(c.g)&&(c.g.length===2||(s.chapter==='winter'&&c.china&&c.g.length===3))&&c.pol&&c.manual&&Array.isArray(c.nb)&&Array.isArray(c.recent)&&Array.isArray(c.reportQueue)&&c.reportQueue.length===6&&c.reportQueue.every(n=>Number.isFinite(n)&&n>=0)&&E.vaccines[c.vaccineProduct]&&['vaccineSupply','dosesToday','dosesGiven','rEffective'].every(k=>Number.isFinite(c[k])&&c[k]>=0)&&
      ['stock','production','beds','icu','economy','education','trust','active','total','dead','reported','shortageDays','productionLevel','capacityLevel','health','air','sea','panic','overload','coverage','severeProtection','newCases','red','yellow','falseFlags','schoolDays','remoteDays'].every(k=>Number.isFinite(c[k])&&c[k]>=0)&&
      c.routes&&['household','school','work','community'].every(k=>Number.isFinite(c.routes[k]))&&c.transmission&&['air','close','surface'].every(k=>Number.isFinite(c.transmission[k]))&&
      c.g.every(g=>g&&(!(s.chapter==='winter'&&c.china)||(Array.isArray(g.wardCohorts)&&Array.isArray(g.longWardCohorts)))&&(g.longWardCohorts===undefined||(Array.isArray(g.longWardCohorts)&&g.longWardCohorts.length<=366&&g.longWardCohorts.every(n=>Number.isFinite(n)&&n>=0)&&Math.abs(g.longWardCohorts.reduce((a,n)=>a+n,0)-g.hLong1)<Math.max(1e-6,g.pop*1e-10)))&&(g.wardCohorts===undefined||(Array.isArray(g.wardCohorts)&&g.wardCohorts.length<=366&&g.wardCohorts.every(n=>Number.isFinite(n)&&n>=0)&&Math.abs(g.wardCohorts.reduce((a,n)=>a+n,0)-g.hRecover)<Math.max(1e-6,g.pop*1e-10)))&&Number.isFinite(g.pop)&&g.pop>0&&fields.every(k=>Number.isFinite(g[k])&&g[k]>=-1e-6)&&Math.abs(fields.reduce((a,k)=>a+g[k],0)-g.pop)<Math.max(1,g.pop*1e-8)&&Array.isArray(g.vax)&&g.vax.every(q=>q&&[1,2,3].includes(q.dose)&&Number.isFinite(q.day)&&Number.isFinite(q.n)&&q.n>=0&&(q.previousDay===undefined||Number.isFinite(q.previousDay)))&&g.vax.reduce((a,q)=>a+q.n,0)<=g.pop+1e-5&&g.vb<=g.v2+1e-5&&g.v2<=g.v1+1e-5&&Math.abs(g.h-g.hIsolation-g.hCritical-g.hRecover-g.hRecover2-g.hRecover3-g.hLong1-g.hLong2-g.hLong3-g.stepdown)<Math.max(1e-6,g.pop*1e-10)&&(!g.riskInitialized||['eHospital','eCritical','eFatal','pHospital','pCritical','pFatal','mHospital','mCritical','mFatal','hFatal','cFatal','wCritical1','wCritical2','wFatal1','wFatal2'].every(k=>Number.isFinite(g[k])&&g[k]>=-1e-6))&&['vi','vh','vs','vd','v1','v2','vb','first'].every(k=>Number.isFinite(g[k])&&g[k]>=0)));
  }
  root.CovidSim={VERSION,END,migrate,isolationPolicy,fields,nodes,policies,milestones,create,step,buy,setPolicy,invest,valid,dateOf,dayOf,stage};
})(typeof window==='undefined'?globalThis:window);
