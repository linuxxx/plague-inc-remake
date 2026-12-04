/* COVID scenario. All coefficients are game assumptions, not fitted estimates.
 * Pure daily compartment model; no browser, network or random dependencies. */
(function(root){
  'use strict';
  const VERSION=1, START=Date.UTC(2019,11,31), END=1104;
  const fields=['s','e','p','a','m','h','c','r','d'];
  const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
  const dayOf=date=>Math.round((Date.parse(date+'T00:00:00Z')-START)/86400000);
  const dateOf=day=>new Date(START+day*86400000).toISOString().slice(0,10);
  const milestones=[
    ['2020-01-23','应急响应','历史背景：武汉离汉通道关闭。各地区的模拟措施仍由本地通报与医疗压力决定。'],
    ['2020-01-29','停课不停学','教育部介绍延期开学与线上教学；场景中的停课会减少校园接触，也会积累教育损失。'],
    ['2020-02-11','健康码阶段','游戏从此日开放中国地区的健康码模拟；各地实际启用日期与规则不同。风险颜色不等于感染检测。'],
    ['2020-03-03','防护用品短缺','WHO 警告需求、抢购和囤积造成防护用品短缺。游戏中的实际缺货由需求和库存决定。'],
    ['2020-03-11','大流行','WHO 将 COVID-19 描述为大流行。模拟疫情规模取决于本局传播。'],
    ['2020-12-31','疫苗接种开放','中国首款新冠疫苗附条件上市。游戏统一从此日开放常规接种，未复刻各国的实际起始日期。'],
    ['2021-06-01','Delta 阶段','游戏切换到 Delta 阶段参数；这是时间简化，不是所有国家的实际流行起始日。'],
    ['2021-12-01','Omicron 阶段','游戏采用较短潜伏期、免疫保护下降与较低个体重症风险的组合；大量感染仍可能挤兑医疗。'],
    ['2022-12-07','防控措施调整','中国新十条发布。模拟中取消中国地区一般场所验码与普遍停课，轻症以居家照护为主。'],
    ['2023-01-08','乙类乙管','中国新冠感染实施乙类乙管。本场景在此结算，现实中的疫情并未在这一天消失。']
  ].map(([date,title,text])=>({day:dayOf(date),date,title,text}));
  const nodes=[
    {id:'pre',name:'症状前传播',cost:8,branch:'传播',desc:'既有症状前传播贡献增加 12%；不会生成病例。'},
    {id:'indoor',name:'室内聚集',cost:12,branch:'传播',desc:'室内接触场景贡献增加 12%，通风仍然有效。'},
    {id:'silent',name:'无症状传播',cost:15,branch:'传播',desc:'无症状比例增加 8 个百分点；有症状人数可能减少。'},
    {id:'household',name:'家庭传播链',cost:16,branch:'传播',desc:'家庭接触贡献增加 15%；隔离配送与分室仍可降低风险。'},
    {id:'fever',name:'发热与干咳',cost:10,branch:'病程',desc:'症状被发现的概率增加，医疗需求增加 8%；防控也会提前。'},
    {id:'lung',name:'肺炎进展',cost:21,requires:'fever',branch:'病程',desc:'有症状病例的住院转归增加 15%；不会把全部感染者变成重症。'},
    {id:'critical',name:'重症进展',cost:27,requires:'lung',branch:'病程',desc:'住院病例转入危重的比例增加 12%，受床位与疫苗影响。'},
    {id:'persistence',name:'传播持续',cost:18,branch:'适应',desc:'有症状传播阶段的模型平均停留时间增加 1 天。'},
    {id:'waning',name:'保护衰减',cost:25,branch:'适应',desc:'康复保护流失速度增加 15%；不立刻改变已有病例。'},
    {id:'escape',name:'再感染压力',cost:29,requires:'waning',branch:'适应',desc:'疫苗防感染效果乘以 0.9；防重症效果保持不变。'}
  ];
  const policies=[
    {id:'masks',name:'口罩倡议',cost:.11,desc:'公共接触保护受实际供应和依从性限制。'},
    {id:'ventilation',name:'通风改造',cost:.16,desc:'降低室内空气传播；不能消除所有接触风险。'},
    {id:'testing',name:'检测与报告',cost:.22,desc:'扩大检出能力；结果延迟 2 天，无症状仍可能漏检。'},
    {id:'isolation',name:'居家隔离',cost:.16,desc:'检出者减少外出；家庭内传播仍然存在。'},
    {id:'schools',name:'学校停课',cost:.12,desc:'减少校园接触；家庭接触与学习损失增加。'},
    {id:'remote',name:'居家办公',cost:.14,desc:'减少办公接触；部分工种不能远程办公，影响产出。'},
    {id:'codes',name:'健康码查验',cost:.12,desc:'仅中国地区、历史开放期间生效。标记风险接触，有误报与延迟。'},
    {id:'ration',name:'口罩限购与保供',cost:.1,desc:'减少囤积，优先医护；仍需要真实口罩产量。'},
    {id:'support',name:'隔离配送与网课',cost:.2,desc:'帮助隔离家庭，缓解教育与生活负担。'},
    {id:'vaccination',name:'疫苗接种',cost:.25,desc:'先高风险人群；两剂间隔 28 天，完成后 14 天产生模型保护。'},
    {id:'booster',name:'加强接种',cost:.18,desc:'2021-10 起开放，完成基础接种 180 天后可加强，14 天生效。'}
  ];
  function group(pop){return {pop,s:pop,e:0,p:0,a:0,m:0,h:0,c:0,r:0,d:0,first:0,v1:0,v2:0,vb:0,vi:0,vs:0,q:[],lastBase:[],lastBoost:[]};}
  function create(map,role='pathogen',origin){
    const cs=map.map((x,i)=>({id:i,name:x.n,pop:x.pop,health:x.hc||.5,air:x.air||0,sea:x.sea||0,nb:x.nb||[],china:x.n==='中国',
      g:[group(x.pop*.84),group(x.pop*.16)],reported:0,reportQueue:[0,0],detected:0,active:0,total:0,dead:0,newCases:0,
      stock:x.pop*.25,production:x.pop*.035,maskSupply:1,medicalPPE:1,shortageDays:0,panic:0,shortage:false,
      beds:x.pop*(.0005+.0015*(x.hc||.5)),icu:x.pop*(.00005+.00015*(x.hc||.5)),overload:0,
      economy:100,education:100,trust:85,pol:{},manual:{},red:0,yellow:0,falseFlags:0,
      vaccinated:0,coverage:0,severeProtection:0,iso:0,schoolDays:0,remoteDays:0,routes:{household:0,school:0,work:0,community:0},
      transmission:{air:0,close:0,surface:0},recent:[],capacityLevel:0,productionLevel:0}));
    const index=Number.isInteger(origin)&&cs[origin]?origin:Math.max(0,cs.findIndex(c=>c.china));
    const s={version:VERSION,day:0,role:role==='response'?'response':'pathogen',origin:index,selected:index,cs,phase:'playing',
      points:20,budget:100,owned:[],earned:0,news:[],events:[],history:[],total:0,first:0,dead:0,active:36,pop:cs.reduce((a,c)=>a+c.pop,0),
      vaccineReady:false,variant:'早期株',speed:0,peak:0,peakHospital:0,ever:1,policyChanges:0};
    const g=cs[index].g[0];g.s-=36;g.e=25;g.p=8;g.m=3;g.first=36;cs[index].total=36;cs[index].active=36;
    addNews(s,'场景开始','2019-12-31 起的历史背景沙盘。人口和接触参数未经真实疫情校准；玩家决策将产生不同于历史的结果。');
    aggregate(s);return s;
  }
  function addNews(s,title,text){s.news.unshift({day:s.day,title,text});s.news=s.news.slice(0,100);}
  function buy(s,id){
    const n=nodes.find(n=>n.id===id);
    if(!n||s.phase!=='playing'||s.role!=='pathogen'||s.owned.includes(id)||s.points<n.cost||(n.requires&&!s.owned.includes(n.requires)))return false;
    s.points-=n.cost;s.owned.push(id);addNews(s,'策略生效：'+n.name,'游戏修正：'+n.desc);return true;
  }
  function setPolicy(s,index,id,value){
    const c=s.cs[index];if(s.role!=='response'||s.phase!=='playing'||index!==s.origin||!c||!policies.some(p=>p.id===id))return false;
    c.manual[id]=value===null?null:!!value;s.policyChanges++;return true;
  }
  function invest(s,index,id){
    const c=s.cs[index];if(!c||index!==s.origin||s.role!=='response'||s.phase!=='playing')return false;
    if(id==='factory'&&c.productionLevel<4&&s.budget>=18){s.budget-=18;c.productionLevel++;c.production+=c.pop*.13;}
    else if(id==='hospital'&&c.capacityLevel<4&&s.budget>=24){s.budget-=24;c.capacityLevel++;c.beds*=1.45;c.icu*=1.45;}
    else return false;
    addNews(s,c.name+'：'+(id==='factory'?'口罩产线扩建':'医疗容量扩建'),'扩建已投入运行。成本为游戏预算点，非实际货币。');return true;
  }
  function stage(s){
    if(s.day>=dayOf('2021-12-01'))return {name:'Omicron',beta:.62,latent:1.3,pre:1.7,asym:.42,severe:.35,escape:.45};
    if(s.day>=dayOf('2021-06-01'))return {name:'Delta',beta:.47,latent:2.4,pre:1.6,asym:.3,severe:1.15,escape:.8};
    return {name:'早期株',beta:.32,latent:3.2,pre:2,asym:.35,severe:1,escape:1};
  }
  function applyPolicies(s,c){
    const per100k=c.reported/c.pop*100000, occupancy=c.overload, late=c.china&&s.day>=dayOf('2022-12-07');
    // Hysteresis prevents alternating restrictions every day near a threshold.
    const active=per100k>1||occupancy>.7||(c.pol.testing&&per100k>.15);
    const strong=per100k>12||occupancy>1||(c.pol.schools&&per100k>3);
    const auto={masks:active,ventilation:active,testing:active,isolation:active,schools:strong&&!late,remote:strong,
      codes:c.china&&active,ration:c.shortageDays>3,support:strong,vaccination:s.vaccineReady,booster:s.day>=dayOf('2021-10-01')};
    for(const p of policies){c.pol[p.id]=c.manual[p.id]==null?auto[p.id]:c.manual[p.id];}
    if(!c.china||s.day<dayOf('2020-02-11')||s.day>=dayOf('2022-12-07'))c.pol.codes=false;
    if(!s.vaccineReady)c.pol.vaccination=false;
    if(s.day<dayOf('2021-10-01'))c.pol.booster=false;
    if(late)c.pol.schools=false;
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
  function vaccine(s,c){
    let capacity=c.pop*.003*(.4+c.health*.6);
    // High-risk group gets first access; queues account for dose spacing and delayed effect.
    for(const g of [c.g[1],c.g[0]]){
      g.vi*=Math.exp(-1/180);g.vs*=Math.exp(-1/360);
      const ready=g.q.filter(q=>q.day<=s.day);g.q=g.q.filter(q=>q.day>s.day);
      for(const q of ready){g.vi=clamp(g.vi+q.n/g.pop*(q.boost?.4:.65));g.vs=clamp(g.vs+q.n/g.pop*(q.boost?.4:.85));}
      if(c.pol.vaccination){
        for(const q of g.lastBase){if(q.day+28>s.day||capacity<=0)continue;const n=Math.min(q.n,capacity);q.n-=n;capacity-=n;g.v2+=n;g.q.push({day:s.day+14,n});g.lastBoost.push({day:s.day,n});}
        g.lastBase=g.lastBase.filter(q=>q.n>1e-8);
      }
      if(c.pol.booster){
        for(const q of g.lastBoost){if(q.day+180>s.day||capacity<=0)continue;const n=Math.min(q.n,capacity);q.n-=n;capacity-=n;g.vb+=n;g.q.push({day:s.day+14,n,boost:true});}
        g.lastBoost=g.lastBoost.filter(q=>q.n>1e-8);
      }
      if(c.pol.vaccination&&capacity>0){const n=Math.min(capacity,Math.max(0,g.pop*.92-g.v1));g.v1+=n;capacity-=n;if(n>0)g.lastBase.push({day:s.day,n});}
    }
    c.vaccinated=c.g.reduce((a,g)=>a+g.v2,0);c.coverage=c.vaccinated/c.pop;
    c.severeProtection=c.g.reduce((a,g)=>a+g.vs*g.pop,0)/c.pop;
  }
  function advanceCountry(s,c,v,importForce){
    const owned=id=>s.owned.includes(id), pol=c.pol;
    const compliance=(.5+c.trust/200)*(s.role==='response'&&c.id===s.origin&&s.budget<=0?.65:1);
    const detection=clamp((pol.testing?.7:.12)*(.4+c.health*.6)+(owned('fever')?.12:0),0,.92);
    const isolated=pol.isolation?detection*compliance:.03;
    const codeEffect=pol.codes?.12*compliance:0;
    const maskEffect=1-(pol.masks?.42*c.maskSupply*compliance:0);
    const ventilation=pol.ventilation?.68:1;
    const weights={household:.3*(1+(pol.schools?.12:0)+(pol.remote?.1:0))*(pol.support?.8:1)*(owned('household')?1.15:1),
      school:.18*(pol.schools?.16:1),work:.25*(pol.remote?.42:1),community:.27*(1-codeEffect)};
    const indoor=owned('indoor')?1.12:1;
    const routeAir=.88*maskEffect*ventilation*indoor, routeClose=.1*maskEffect, routeSurface=.02;
    const routeSum=routeAir+routeClose+routeSurface;
    const weightSum=Object.values(weights).reduce((a,b)=>a+b,0);
    const infectious=c.g.reduce((sum,g)=>sum+g.p*(owned('pre')?1.12:1)+g.a*.7+g.m*(1-isolated*.85),0);
    const force=v.beta*infectious/c.pop*weightSum*routeSum;
    const travel=importForce*(1-(pol.testing?.5:0))*(1-(pol.remote?.3:0));
    c.newCases=0;let newReports=0, hospital=c.g.reduce((a,g)=>a+g.h,0), critical=c.g.reduce((a,g)=>a+g.c,0);
    c.overload=Math.max(hospital/c.beds,critical/c.icu);
    const excess=clamp(c.overload-1,0,3);
    c.g.forEach((g,i)=>{
      const lost=g.r*(1/240)*(owned('waning')?1.15:1)*(v.name==='Omicron'?1.5:1);
      const susceptible=g.s+lost;
      const protection=g.vi*v.escape*(owned('escape')?.9:1);
      const exposed=susceptible*(1-Math.exp(-(force+travel)*(1-protection)));
      const latentOut=g.e/v.latent, preOut=g.p/v.pre;
      const asym=clamp(v.asym+(owned('silent')?.08:0));
      const asymOut=g.a/6, mildOut=g.m/(owned('persistence')?8:7), hospOut=g.h/9, critOut=g.c/11;
      const severe=(i===1?.14:.018)*v.severe*(1-g.vs)*(owned('lung')?1.15:1)*(owned('fever')?1.08:1);
      const criticalRate=(i===1?.25:.15)*(owned('critical')?1.12:1);
      const mortality=clamp((i===1?.3:.16)*(1+excess*.45)*(1+(1-c.medicalPPE)*.25),0,.9);
      const first=exposed*clamp((g.pop-g.first)/Math.max(1,susceptible));g.first+=first;
      g.s=susceptible-exposed;g.e+=exposed-latentOut;g.p+=latentOut-preOut;
      g.a+=preOut*asym-asymOut;g.m+=preOut*(1-asym)-mildOut;
      g.h+=mildOut*severe-hospOut;g.c+=hospOut*criticalRate-critOut;
      const deaths=critOut*mortality;
      g.d+=deaths;g.r+=asymOut+mildOut*(1-severe)+hospOut*(1-criticalRate)+critOut-deaths-lost;
      c.newCases+=exposed;newReports+=preOut*(1-asym)*detection+preOut*asym*(pol.testing?.18:.01);
    });
    c.total+=c.newCases;c.detected=c.reportQueue.shift();c.reportQueue.push(newReports);
    c.reported=c.reported*(6/7)+c.detected;
    c.active=c.g.reduce((a,g)=>a+g.e+g.p+g.a+g.m+g.h+g.c,0);c.dead=c.g.reduce((a,g)=>a+g.d,0);
    c.iso=pol.isolation?Math.min(c.active,c.reported)*compliance:0;
    // Administrative risk labels are not a disease compartment. False flags are explicit.
    c.red=pol.codes?Math.min(c.pop-c.dead,c.reported*.75):0;
    c.falseFlags=pol.codes?Math.min((c.pop-c.dead)*.001,c.reported*.25+5):0;
    c.yellow=pol.codes?Math.min(c.pop-c.dead-c.red,c.reported*2+c.falseFlags):0;
    for(const key of Object.keys(weights))c.routes[key]=c.newCases*weights[key]/weightSum;
    c.transmission={air:c.newCases*routeAir/routeSum,close:c.newCases*routeClose/routeSum,surface:c.newCases*routeSurface/routeSum};
    c.recent.push(c.newCases);if(c.recent.length>60)c.recent.shift();
  }
  function aggregate(s){
    s.active=0;s.dead=0;s.first=0;s.total=0;s.ever=0;let hospital=0;
    for(const c of s.cs){s.active+=c.active;s.dead+=c.dead;s.total+=c.total;if(c.total>=1)s.ever++;for(const g of c.g){s.first+=g.first;hospital+=g.h+g.c;}}
    s.peak=Math.max(s.peak,s.active);s.peakHospital=Math.max(s.peakHospital,hospital);
  }
  function step(s){
    if(s.phase!=='playing')return s;
    s.day++;s.vaccineReady=s.day>=dayOf('2020-12-31');const v=stage(s);s.variant=v.name;
    for(const event of milestones){if(event.day===s.day){s.events.push(event.day);addNews(s,event.title,event.text);}}
    const prevalence=s.cs.map(c=>c.g.reduce((a,g)=>a+g.p+g.a+g.m,0)/c.pop);
    const airWeight=s.cs.reduce((a,c)=>a+c.air,0)||1;
    const worldTravel=s.cs.reduce((a,c,i)=>a+prevalence[i]*c.air,0)/airWeight;
    for(const c of s.cs){
      applyPolicies(s,c);supplies(s,c);vaccine(s,c);
      const neighbors=c.nb.filter(i=>s.cs[i]);
      const land=neighbors.length?neighbors.reduce((a,i)=>a+prevalence[i],0)/neighbors.length:0;
      advanceCountry(s,c,v,worldTravel*(c.air+c.sea*.5)*.0003+land*.0008);
    }
    aggregate(s);
    const earned=Math.floor(9*Math.log2(1+s.first/5000));
    s.points+=Math.max(0,earned-s.earned);s.earned=Math.max(s.earned,earned);
    const target=s.cs[s.origin];
    if(s.role==='response'){
      // Budget is charged only for the home region. Other countries remain autonomous.
      const cost=policies.reduce((a,p)=>a+(target.pol[p.id]?p.cost:0),0);
      s.budget=clamp(s.budget+1.3*target.economy/100-cost,0,180);
    }
    if(s.day%7===0||s.day===1)s.history.push({day:s.day,active:s.active,dead:s.dead,newCases:s.cs.reduce((a,c)=>a+c.newCases,0),hospital:s.cs.reduce((a,c)=>a+c.g.reduce((b,g)=>b+g.h+g.c,0),0)});
    if(s.day>=END){s.phase='ended';s.speed=0;addNews(s,'场景结算','历史时间窗结束。查看传播、医疗、接种和社会影响；这不表示现实疫情已终结。');}
    return s;
  }
  function valid(s){
    if(!s||s.version!==VERSION||!Array.isArray(s.cs)||!s.cs.length||!Number.isInteger(s.day)||s.day<0||s.day>END||!['pathogen','response'].includes(s.role)||!['playing','ended'].includes(s.phase))return false;
    if(!Number.isInteger(s.origin)||!Number.isInteger(s.selected)||!s.cs[s.origin]||!s.cs[s.selected]||!Array.isArray(s.owned)||!Array.isArray(s.history)||!Array.isArray(s.news)||!Array.isArray(s.events))return false;
    if(!s.owned.every(id=>nodes.some(n=>n.id===id))||!s.news.every(n=>n&&Number.isFinite(n.day)&&typeof n.title==='string'&&typeof n.text==='string')||!s.history.every(h=>h&&['day','active','dead','newCases','hospital'].every(k=>Number.isFinite(h[k])&&h[k]>=0)))return false;
    if(!['budget','points','earned','pop','peak','peakHospital'].every(k=>Number.isFinite(s[k])&&s[k]>=0))return false;
    return s.cs.every((c,index)=>c&&c.id===index&&typeof c.name==='string'&&Number.isFinite(c.pop)&&c.pop>0&&Array.isArray(c.g)&&c.g.length===2&&c.pol&&c.manual&&Array.isArray(c.nb)&&Array.isArray(c.recent)&&Array.isArray(c.reportQueue)&&c.reportQueue.length===2&&c.reportQueue.every(Number.isFinite)&&
      ['stock','production','beds','icu','economy','education','trust','active','total','dead','reported','shortageDays','productionLevel','capacityLevel','health','air','sea','panic','overload','coverage','severeProtection','newCases','red','yellow','falseFlags','schoolDays','remoteDays'].every(k=>Number.isFinite(c[k])&&c[k]>=0)&&
      c.routes&&['household','school','work','community'].every(k=>Number.isFinite(c.routes[k]))&&c.transmission&&['air','close','surface'].every(k=>Number.isFinite(c.transmission[k]))&&
      c.g.every(g=>g&&Number.isFinite(g.pop)&&g.pop>0&&fields.every(k=>Number.isFinite(g[k])&&g[k]>=-1e-6)&&Math.abs(fields.reduce((a,k)=>a+g[k],0)-g.pop)<Math.max(1,g.pop*1e-8)&&['q','lastBase','lastBoost'].every(k=>Array.isArray(g[k])&&g[k].every(q=>q&&Number.isFinite(q.day)&&Number.isFinite(q.n)&&q.n>=0))&&['vi','vs','v1','v2','vb','first'].every(k=>Number.isFinite(g[k])&&g[k]>=0)));
  }
  root.CovidSim={VERSION,END,fields,nodes,policies,milestones,create,step,buy,setPolicy,invest,valid,dateOf,dayOf,stage};
})(typeof window==='undefined'?globalThis:window);
