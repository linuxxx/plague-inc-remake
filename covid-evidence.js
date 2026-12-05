/* Literature estimates, endpoints and provenance. Values are proportions unless noted.
 * These are historical, population-specific estimates, not universal clinical constants. */
(function(root){
  'use strict';
  const sources={
    li:{title:'Li et al., NEJM 2020 · 武汉早期 425 例',url:'https://doi.org/10.1056/NEJMoa2001316',design:'早期病例与传播链分析',population:'武汉，2019-12 至 2020-01'},
    deltaPreprint:{title:'Kang et al., medRxiv 2021 · 广东 Delta 预印本',url:'https://doi.org/10.1101/2021.08.12.21261991',design:'暴发传播模型预印本；R₀ 6.4 并非最终论文摘要中的估计',population:'广东 2021-05—06；参考值，研究版本有差异'},
    heCorrection:{title:'He et al. · 2020 作者勘误',url:'https://www.nature.com/articles/s41591-020-1016-z',design:'勘误：症状前比例置信区间更新',population:'原研究点估计 44% 不变；起始传染时间估计亦已修正'},
    omicronCorrection:{title:'Zhu et al. · 2026 出版社更正',url:'https://doi.org/10.1186/s12889-026-26853-z',design:'更正数据可用性声明：原始数据不能公开共享',population:'不能声称已复现原论文拟合；这里只使用已发表的参数'},
    nyberg:{title:'Nyberg et al., Lancet 2022 · Omicron / Delta 结局',url:'https://doi.org/10.1016/S0140-6736(22)00462-7',design:'英格兰病例队列，经调整的危险比',population:'2021-11—2022-01；死亡 HR 不等于 IFR 比，迁移到中国及 BA.2 仍为近似'},
    delta:{title:'Kang et al., Eurosurveillance 2022 · 广东 Delta',url:'https://pmc.ncbi.nlm.nih.gov/articles/PMC8915401/',design:'暴发调查与传播动力学估计',population:'广东，2021-05—06'},
    omicron:{title:'Zhu et al., BMC Public Health 2023 · 上海 BA.2',url:'https://doi.org/10.1186/s12889-023-15596-w',design:'年龄结构模型，拟合上海通报数据',population:'上海，2022-02—06；R₀ 为模型估计'},
    incubation:{title:'Wu et al., JAMA Network Open 2022 · 潜伏期分析',url:'https://jamanetwork.com/journals/jamanetworkopen/fullarticle/2795489/',design:'系统综述与荟萃分析',population:'不同地区与变异株；存在研究间异质性'},
    he:{title:'He et al., Nature Medicine 2020 · 症状前传染',url:'https://doi.org/10.1038/s41591-020-0869-5',design:'病毒排出与传播链模型；已纳入 2020 年作者勘误，44% 的区间改为 30%—57%',population:'早期 94 名患者、77 对传播链'},
    verity:{title:'Verity et al., Lancet Infectious Diseases 2020 · 病程与 IFR',url:'https://doi.org/10.1016/S1473-3099(20)30243-7',design:'年龄分层与结局延迟校正模型',population:'早期中国与境外数据；感染致死率不等于确诊病死率'},
    wang:{title:'Wang et al., JAMA 2020 · 武汉住院病程',url:'https://doi.org/10.1001/jama.2020.1585',design:'单中心回顾性住院病例研究',population:'武汉 138 名住院患者，2020-01；不能用于估计所有感染者住院率'},
    asym:{title:'Lavezzo et al., Nature 2020 · 意大利 Vo’ 普筛',url:'https://doi.org/10.1038/s41586-020-2488-1',design:'全社区两轮普筛',population:'意大利 Vo’，2020-02—03；人群可迁移性有限'},
    coronaDelta:{title:'Li et al., Annals of Internal Medicine 2022 · 灭活疫苗与 Delta',url:'https://pubmed.ncbi.nlm.nih.gov/35099990/',design:'10,805 名密接者的回顾性队列',population:'广东 Delta，2021-05—06；CoronaVac 与 BBIBP 混合，老年接种者很少'},
    tartof:{title:'Tartof et al., Lancet 2021 · BNT162b2 衰减',url:'https://pubmed.ncbi.nlm.nih.gov/34619098/',design:'医疗系统回顾性队列',population:'美国南加州，≥12 岁，2020-12—2021-08'},
    lau:{title:'Lau et al., Nature Medicine 2023 · BA.2 防感染衰减',url:'https://www.nature.com/articles/s41591-023-02219-5',design:'5,310 人社区血清调查与模型',population:'香港 BA.2，2022-01—07；结局为所有感染，随访锚点 7 / 100 天'},
    mcmenamin:{title:'McMenamin et al., Lancet Infectious Diseases 2022 · BA.2 重症',url:'https://pubmed.ncbi.nlm.nih.gov/35850128/',design:'人群观察性研究，按年龄、性别、日期调整',population:'香港 BA.2，2021-12—2022-03；结局为重症或死亡，不能直接当作防感染率'},
    masks:{title:'Abaluck et al., Science 2022 · 孟加拉口罩随机试验',url:'https://doi.org/10.1126/science.abi9069',design:'600 个村庄的集群随机试验',population:'孟加拉国成人，2020-11—2021-04；口罩推广项目，不是单只口罩过滤率'},
    contacts:{title:'Zhang et al., Science 2020 · 中国接触调查',url:'https://pubmed.ncbi.nlm.nih.gov/32350060/',design:'武汉、上海前后接触调查',population:'武汉 14.6 → 2.0 次/日；多项措施同时实施，不能分别归因'},
    brauner:{title:'Brauner et al., Science 2021 · 非药物措施',url:'https://doi.org/10.1126/science.abd9338',design:'41 国分层模型与敏感性分析',population:'2020 年首波；关闭学校与高校是一个联合干预，措施高度相关'},
    isolation:{title:'Bi et al., Lancet Infectious Diseases 2020 · 深圳追踪',url:'https://doi.org/10.1016/S1473-3099(20)30287-5',design:'391 例及 1,286 名密接者的回顾性队列',population:'深圳，2020-01—02；接触追踪缩短隔离延迟，非健康码独立效应'},
    ventilation:{title:'Gettings et al., CDC MMWR 2021 · 学校通风',url:'https://www.cdc.gov/mmwr/volumes/70/wr/mm7021e1.htm',design:'169 所小学的观察性调查',population:'美国佐治亚州，2020-11—12；关联不能证明独立因果'},
    census:{title:'国家统计局 · 第七次人口普查第五号公报',url:'https://www.stats.gov.cn/sj/zxfb/202302/t20230203_1901085.html',design:'2020 年全国人口普查',population:'中国大陆人口及 60 岁以上占比'},
    rollout:{title:'OWID 中国接种数据 · 行内保留官方通报来源',url:'https://github.com/owid/covid-19-data/blob/master/public/data/vaccinations/country_data/China.csv',design:'官方通报整理；已随游戏冻结快照',population:'2020-12—2023-01-26；累计剂次含不同疫苗程序，不能直接当作接种人数'}
  };
  const parameters=[
    ['earlyR','早期参考 R₀',2.2,[1.4,3.9],'人/感染者','li','转换为模型单位感染者的终身二代感染数；不直接把 R₀ 当每日增幅。'],
    ['deltaR','Delta 参考 R₀',6.4,[3.7,9.3],'人/感染者','deltaPreprint','广东预印本暴发估计；迁移到全球属于参考情景。'],
    ['omicronR','BA.2 参考 R₀',7.9,[7.4,8.4],'人/感染者','omicron','上海模型估计；不把它当成所有 Omicron 亚型的常数。'],
    ['earlyInc','早期平均潜伏期',5.2,[4.1,7.0],'天','li','潜伏期 = 感染至出现症状，包含症状前传染阶段。'],
    ['deltaInc','Delta 平均潜伏期',4.41,[3.76,5.05],'天','incubation','采用汇总均值；不是所有个体固定 4.41 天。'],
    ['omicronInc','Omicron 平均潜伏期',3.42,[2.88,3.96],'天','incubation','通过分舱停留时间实现；研究间差异较大。'],
    ['preFraction','早期症状前传播比例',.44,[.30,.57],'比例','he','用于校准有症状感染者的症状前贡献；Omicron 缺少同口径数据，沿用并标为迁移；Delta 使用独立估计。'],
    ['omicronDeathHR','Omicron 相对 Delta 死亡 HR',.31,[.26,.37],'危险比','nyberg','以 1−(1−基线风险)^HR 映射风险；病例队列 HR 迁移为感染风险仍需外部验证。'],
    ['deltaPreFraction','Delta 症状前传播比例',.731,[.329,.914],'比例（可信区间）','delta','广东最终论文估计；仅用于 Delta，不沿用早期株 44%。'],
    ['asym','持续无症状比例参考',.425,[.315,.546],'比例','asym','Vo’ 普筛估计；作为共用基线，不能冒充各株中国真实比例。'],
    ['onsetDeath','症状至死亡平均时间',17.8,[16.9,19.2],'天','verity','仅死亡结局队列；不作为全部病例的感染期。'],
    ['onsetDischarge','症状至出院平均时间',24.7,[22.9,28.1],'天','verity','仅住院存活者；不会把轻症全设为住院。'],
    ['admission','症状至住院时间',7,[4,8],'天（中位数 / IQR）','wang','模型将中位数作为平均值近似，明确不是重新估计出的均值。'],
    ['ifrYoung','早期 <60 岁感染致死率',.00145,[.000883,.00317],'比例','verity','以感染者为分母，基线无接种；经条件转归概率还原此目标。'],
    ['ifrOlder','早期 ≥60 岁感染致死率',.0328,[.0182,.0618],'比例','verity','仅早期年龄组参考，年龄组内差异未展开。'],
    ['maskRR','口罩推广项目 aPR',.91,[.82,1.0],'相对风险','masks','有症状血清阳性结局；换算为参考风险下的暴露比近似，不解释成单人防感染率。'],
    ['schoolRR','关闭学校与高校的 R 比',.62,[.46,.84],'相对再生数','brauner','学校与高校联合干预；不得再叠加一份校园接触折扣。'],
    ['contactRatio','综合接触限制的接触比',2/14.6,null,'相对接触量','contacts','只在综合接触限制启用时使用，覆盖停课/办公的重复效应。'],
    ['isolationDelay','常规发现至隔离的症状后时间',4.6,[4.1,5.0],'天','isolation','模型报告与隔离经过延迟队列，不能即时隔离刚出现的病例。'],
    ['tracingGain','接触追踪缩短隔离延迟',1.9,[1.1,2.7],'天','isolation','仅检测、追踪及隔离联动生效；健康码本身不附加固定防感染倍率。'],
    ['ventRR','学校改善通风的发病率比',.61,null,'相对风险','ventilation','仅映射学校场景；观察性关联迁移，非所有室内空间的统一效果。']
  ].map(([id,name,value,interval,unit,source,mapping])=>({id,name,value,interval,unit,source,mapping}));
  const value=id=>parameters.find(p=>p.id===id).value;
  const variants={
    early:{id:'early',name:'早期株',r0:value('earlyR'),incubation:value('earlyInc'),pre:2.3,preFraction:value('preFraction'),ifrScale:1},
    delta:{id:'delta',name:'Delta',r0:value('deltaR'),incubation:value('deltaInc'),pre:2,preFraction:value('deltaPreFraction'),ifrScale:1},
    omicron:{id:'omicron',name:'Omicron BA.2 参考',r0:value('omicronR'),incubation:value('omicronInc'),pre:1.5,preFraction:value('preFraction'),ifrScale:value('omicronDeathHR')}
  };
  // Each curve describes protection conditional on having received this dose,
  // NOT population-average protection and NOT extra protection added to old doses.
  const vaccines={
    coronavac:{name:'CoronaVac / 灭活疫苗参考',interval:28,
      preOmicron:{infection:[.518,.518],hospital:.784,severe:.784,death:.784,source:'coronaDelta',note:'2021 期借用广东两款灭活疫苗的混合队列；肺炎结局代理住院/重症，未把 100% 的零事件点估计当成绝对保护。时间衰减未识别。'},
      omicron:{infection:{2:[.05,.01],3:[.30,.06]},severe:{2:[.917,.699],3:[.979,.979]},source:'lau',clinicalSource:'mcmenamin'}},
    bnt162b2:{name:'BNT162b2 mRNA 参考',interval:21,
      preOmicron:{infection:[.93,.53],hospital:.90,severe:.90,death:.90,source:'tartof',note:'Delta 防感染首月 / 四个月锚点；住院结局迁移为重症与死亡代理，非独立结局估计；为保持嵌套结局一致，模型的临床保护下限为同期防感染保护。'},
      omicron:{infection:{2:[.13,.07],3:[.48,.26]},severe:{2:[.963,.893],3:[.979,.979]},source:'lau',clinicalSource:'mcmenamin'}}
  };
  const residual=[
    'R₀、潜伏期和部分结局来自不同研究人群，组合模型仍需外部验证；这不是对 175 个地区病例曲线的逐地拟合。',
    '纪事篇章及非中国地区：住院与 ICU 基础比例（<60 岁 1.8% / 住院的 25%，≥60 岁 14% / 35%）、跨境输入、医疗超载惩罚、资源价格与政策阈值尚未拟合。Delta 沿用早期 IFR，Omicron 使用英格兰危险比迁移，不等于中国实测 IFR。中国年末篇章改用上海 BA.2 年龄风险并拟合全国在院指标，详见上方专项报告。',
    '非中国地区的年龄结构、疫苗品种和接种速度为代理；中国真实接种剂次约束供给，混合疫苗程序无法精确还原为统一两剂程序。',
    '单项居家办公缺少可独立迁移的因果效果，保留情景参数；综合接触限制改用实测接触下降，二者不重复相乘。',
    '疫苗防感染随时间使用有观测端点的曲线；超过研究随访上限固定为最后端点，不继续编造指数衰减。防重症时间衰减暂不另设未经核对的常数。',
    '症状前分舱平均 2.3 / 2 / 1.5 天、无症状传染期 6 天及相对传染性 0.7、纪事篇章康复免疫平均 240 天（Omicron 加速 1.5 倍）；年末篇章短窗口基线不含再感染，购买保护衰减策略会启用游戏再感染机制均为尚未识别的形状参数。其余病程分配只约束平均时长，未拟合完整分布。',
    '空气 / 近接 / 表面的 88 / 10 / 2 和场景接触分摊是显示假设；疫苗使用年龄组平均保护，尚未细分感染史与混合免疫，不能精确重现疫苗突破感染人群的选择效应。',
    '健康码通过延迟与接触追踪机制联动；赋码比例与误标数量为展示假设，不声称从真实健康码数据库推断。'
  ];
  root.CovidEvidence={version:3,reviewed:'2026-12-05',sources,parameters,value,variants,vaccines,residual,china:{population:1411778724,olderShare:.187}};
})(typeof window==='undefined'?globalThis:window);
