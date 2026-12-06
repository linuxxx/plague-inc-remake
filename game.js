/* ================= 瘟疫公司 · 复刻版 (game engine) ================= */
//<SIM>
var BAL = {
  r0: 0.00145,             // 病毒基本传染系数（乘 传染性）
  kLand: 0.0045,          // 陆路跨境
  kAir: 0.055,            // 空港
  kSea: 0.035,            // 海港
  deathCoef: 0.0010,     // 致死系数
  cureBase: 0.15,
  cureNoticeSev: 8,       // 严重性超过此值，各国开始重视
  dnaBubbleStartDays: 6, // 零星病例的基础收集间隔，随当前感染规模缩短。
  dnaBubbleMinDays: 1.6, // 后期限制密度，避免气泡遮挡地图。
  bioBubbleDays: 3.2 / 0.28, // 红色事件保持原有平均频率，不随 DNA 奖励加速。
  daySec: 1.4             // 1× 时一天多少秒
};

var DIFFICULTIES = {
  easy: { name:'简单', points:5, costMul:1, cureMul:0.72, note:'升级花费较低，解药研发较慢。' },
  normal: { name:'普通', points:3, costMul:1.25, cureMul:1.68, latePressure:1.12, note:'病例会逐步恢复，需要建立持续传播。公开疫情扩大后，人类研发投入会增加。' },
  hard: { name:'困难', points:3, costMul:1.35, cureMul:1.90, note:'进化更贵，解药研发更快。传播不足时，病例恢复会使传播链消退。' }
};
// Per-preset opening wallet and opponent clock, in easy / normal / hard order.
var CAMPAIGN_BALANCE = {
  bacteria: {opening:[12, 17, 18], clock:[1, 0.85, 0.84]},
  virus: {opening:[12, 16, 16], clock:[1, 1, 1]},
  fungus: {opening:[14, 17, 18], clock:[1, 0.84, 0.815]},
  parasite: {opening:[14, 17, 18], clock:[1, 0.84, 0.82]},
  covid: {opening:[12, 10, 8], clock:[13, 2.4, 1.6], chronicleClock:[10.5, 2.26, 1.52]},
  demon: {opening:[8, 8, 8], clock:[218, 3.45, 1.22]}
};
function campaignRules(pid, difficulty, chapter) {
  var base = DIFFICULTIES[difficulty];
  var profile = CAMPAIGN_BALANCE[pid];
  var index = ['easy','normal','hard'].indexOf(difficulty);
  return Object.assign({}, base, {
    openingDna: profile.opening[index],
    cureMul: base.cureMul * (chapter === 'chronicle' && profile.chronicleClock ? profile.chronicleClock[index] : profile.clock[index])
  });
}
// Version-one scenario saves keep the clock that was active when the run began.
function savedCampaignRules(s, chapter) {
  if (s.balanceVersion !== 1 && s.balanceVersion !== 2) return DIFFICULTIES[s.diff];
  var rules = campaignRules(s.pid, s.diff, chapter);
  if (s.balanceVersion === 1) {
    var oldClock;
    if (s.pid === 'demon') oldClock = {easy:214, normal:3.3}[s.diff];
    if (s.pid === 'covid' && chapter === 'chronicle' && s.diff === 'normal') oldClock = 2.15;
    if (oldClock !== undefined) rules.cureMul = DIFFICULTIES[s.diff].cureMul * oldClock;
  }
  return rules;
}
var WORLD_DEATH_TARGET = 0.95;
var EVOLUTION_OBSERVATION_DAYS = 8;
var EVOLUTION_OBSERVATION_LIMIT = 3;
var WHO_RESPONSE_COUNTRIES = 3;
var WHO_RESPONSE_CASES = 1000;
var GLOBAL_EMERGENCY_COUNTRIES = 20;
var GLOBAL_EMERGENCY_CASES = 1000000;
var GLOBAL_EMERGENCY_CURE_BONUS = 0.10;
var COUNTRY_RESPONSES = [
  {name:'尚未响应', bonus:0, eventMultiplier:1},
  {name:'病例监测', bonus:0.005, eventMultiplier:0.95},
  {name:'协同应对', bonus:0.10, eventMultiplier:0.40},
  {name:'应急动员', bonus:0.20, eventMultiplier:0}
];
var MAP_REWARDS = [
  {coverage:2, points:1}, {coverage:5, points:2}, {coverage:10, points:2},
  {coverage:20, points:3}, {coverage:35, points:3}, {coverage:50, points:4},
  {coverage:70, points:4}, {coverage:90, points:5}, {coverage:100, points:6}
];
// Cumulative earnings and paid choices both gate the next tier.
var SYSTEM_UPGRADES = {
  easy:   [[20,2],[48,4],[90,7],[145,11]],
  normal: [[26,2],[65,6],[120,10],[190,16]],
  hard:   [[34,3],[80,8],[145,13],[215,19]]
};
function nextSystemTier(s) {
  var target = SYSTEM_UPGRADES[s.diff][s.systemLevel-1];
  return target && {points:target[0], evolutions:target[1]};
}

var PATHOGENS = {
  demon: {name:'A Demon Awakens · 恶魔苏醒',ic:'👹',inf:1,sev:0,let:0,mut:0,dna:1,desc:'附身与心灵链接，恐惧／痛苦／憎恨三条路线。原场景57项进化、23个事件，直接开玩。'},
  covid: {name:'新冠肺炎',ic:'🦠',inf:8,sev:1,let:1,mut:0,dna:1,desc:'36例起步，40项进化；临床参考真实资料，后期能力为虚构游戏规则。'},
  bacteria: { name:'细菌', ic:'🦠', inf:8,  sev:1, let:1, mut:0.005, dna:1.00,
    desc:'传播均衡、症状较轻，适合稳步进化。' },
  virus:    { name:'病毒', ic:'🧬', inf:11, sev:2, let:2, mut:0.022, dna:0.95,
    desc:'基础传播最快，突变频繁，需留意症状带来的研发压力。' },
  fungus:   { name:'真菌', ic:'🍄', inf:6,  sev:2, let:1, mut:0.003, dna:1.10,
    desc:'基础传播慢、突变最少，更依赖适合起点的传播进化。' },
  parasite: { name:'寄生虫', ic:'🪱', inf:7,  sev:4, let:3, mut:0.007, dna:1.00,
    desc:'初始症状较重，致死进化后的死亡压力更大。' }
};

var NODES = [
 // ---- 传播：部分增益前置到一级，各途径满级总强度保持不变。 ----
 {id:'air1', cat:'tra', group:'空气传播', n:'空气传播一级',  ic:'💨', c:4,  pathway:'air', power:6, req:[]},
 {id:'air2', cat:'tra', group:'空气传播', n:'空气传播二级', ic:'💨', c:9,  pathway:'air', power:5, req:['air1']},
 {id:'air3', cat:'tra', group:'空气传播', n:'空气传播三级', ic:'🌪️', c:16, pathway:'air', power:7, req:['air2'], systemLevel:5},
 {id:'wat1', cat:'tra', group:'水源传播', n:'水源传播一级',  ic:'💧', c:4,  pathway:'water', power:6, req:[]},
 {id:'wat2', cat:'tra', group:'水源传播', n:'水源传播二级', ic:'💧', c:10, pathway:'water', power:5, req:['wat1']},
 {id:'wat3', cat:'tra', group:'水源传播', n:'水源传播三级', ic:'🌊', c:15, pathway:'water', power:6, req:['wat2'], systemLevel:5},
 {id:'live1',cat:'tra', group:'动物接触', n:'牲畜接触一级', ic:'🐄', c:5,  pathway:'livestock', power:6, req:[]},
 {id:'live2',cat:'tra', group:'动物接触', n:'牲畜接触二级', ic:'🐄', c:11, pathway:'livestock', power:5, req:['live1'], systemLevel:3},
 {id:'live3',cat:'tra', group:'动物接触', n:'牲畜接触三级', ic:'🐖', c:14, pathway:'livestock', power:5, req:['live2'], systemLevel:4},
 {id:'rod1', cat:'tra', group:'动物接触', n:'鼠类接触一级', ic:'🐀', c:5,  pathway:'rodent', power:6, req:[]},
 {id:'rod2', cat:'tra', group:'动物接触', n:'鼠类接触二级', ic:'🐀', c:10, pathway:'rodent', power:3, req:['rod1']},
 {id:'ins1', cat:'tra', group:'虫媒传播', n:'虫媒传播一级', ic:'🦟', c:6,  pathway:'insect', power:7, req:[]},
 {id:'ins2', cat:'tra', group:'虫媒传播', n:'虫媒传播二级', ic:'🦟', c:11, pathway:'insect', power:5, req:['ins1'], systemLevel:3},
 {id:'ins3', cat:'tra', group:'虫媒传播', n:'虫媒传播三级', ic:'🪰', c:14, pathway:'insect', power:5, req:['ins2'], systemLevel:4},
 {id:'blo1', cat:'tra', group:'血液传播', n:'血液传播一级',  ic:'🩸', c:7,  pathway:'blood', power:7, req:[]},
 {id:'blo2', cat:'tra', group:'血液传播', n:'血液传播二级', ic:'🩸', c:13, pathway:'blood', power:4, req:['blo1'], systemLevel:3},
 // ---- 症状 ----
 {id:'nau', cat:'sym', group:'消化道', n:'恶心',       ic:'🤢', c:2, sev:1, req:[]},
 {id:'vom', cat:'sym', group:'消化道', n:'呕吐',       ic:'🤮', c:4, sev:2, inf:1, req:['nau']},
 {id:'dia', cat:'sym', group:'消化道', n:'腹泻',       ic:'🚽', c:5, sev:2, inf:1, req:['vom'], systemLevel:3},
 {id:'dys', cat:'sym', group:'消化道', n:'痢疾',       ic:'💩', c:8, sev:3, let:2, req:['dia'], systemLevel:4},
 {id:'cou', cat:'sym', group:'呼吸道', n:'咳嗽',       ic:'😷', c:2, inf:1, sev:1, req:[]},
 {id:'sne', cat:'sym', group:'呼吸道', n:'喷嚏',       ic:'🤧', c:3, inf:2, req:['cou']},
 {id:'pne', cat:'sym', group:'呼吸道', n:'肺炎',       ic:'🫁', c:9, sev:4, let:2, req:['sne'], systemLevel:3},
 {id:'arf', cat:'sym', group:'呼吸道', n:'呼吸衰竭',   ic:'💀', c:14, sev:3, let:6, req:['pne'], systemLevel:4},
 {id:'ras', cat:'sym', group:'皮肤与出血', n:'皮疹',       ic:'🔴', c:3, sev:1, req:[]},
 {id:'swe', cat:'sym', group:'皮肤与出血', n:'出汗',       ic:'💦', c:4, inf:1, sev:1, req:['ras']},
 {id:'les', cat:'sym', group:'皮肤与出血', n:'皮肤病变',   ic:'🟣', c:6, sev:2, req:['swe'], systemLevel:3},
 {id:'nec', cat:'sym', group:'皮肤与出血', n:'坏死',       ic:'⚫', c:12, sev:2, let:4, req:['les'], systemLevel:4},
 {id:'hem', cat:'sym', group:'皮肤与出血', n:'内出血',     ic:'🩸', c:15, sev:2, let:6, req:['nec'], systemLevel:5},
 {id:'fev', cat:'sym', group:'发热与神经', n:'发热',       ic:'🌡️', c:3, sev:2, inf:1, req:[]},
 {id:'hea', cat:'sym', group:'发热与神经', n:'头痛',       ic:'🤕', c:5, sev:1, inf:1, req:['fev']},
 {id:'ins', cat:'sym', group:'发热与神经', n:'失眠',       ic:'😵', c:6, sev:1, req:['hea'], systemLevel:3},
 {id:'psy', cat:'sym', group:'发热与神经', n:'精神错乱',   ic:'🌀', c:10, sev:3, inf:1, req:['ins'], systemLevel:4},
 {id:'com', cat:'sym', group:'发热与神经', n:'昏迷',       ic:'😴', c:13, sev:2, let:4, req:['psy'], systemLevel:5},
 {id:'mus', cat:'sym', group:'肌肉与器官', n:'肌肉疼痛',   ic:'💪', c:4, sev:1, req:[]},
 {id:'joi', cat:'sym', group:'肌肉与器官', n:'关节痛',     ic:'🦴', c:6, sev:2, req:['mus']},
 {id:'par', cat:'sym', group:'肌肉与器官', n:'瘫痪',       ic:'♿', c:11, sev:3, let:3, req:['joi'], systemLevel:3},
 {id:'tof', cat:'sym', group:'肌肉与器官', n:'全面器官衰竭', ic:'☠️', c:18, sev:3, let:10, req:['par'], systemLevel:5},
 {id:'ane', cat:'sym', group:'血液与免疫', n:'贫血',       ic:'🩹', c:5, sev:2, let:1, req:[]},
 {id:'imm', cat:'sym', group:'血液与免疫', n:'免疫抑制',   ic:'🛡️', c:12, sev:2, inf:3, req:['ane'], systemLevel:3},
 // ---- 能力 ----
 {id:'cold1', cat:'abi', group:'抗寒', n:'抗寒一级',   ic:'❄️', c:5,  cold:0.35, req:[]},
 {id:'cold2', cat:'abi', group:'抗寒', n:'抗寒二级',  ic:'❄️', c:10, cold:0.40, req:['cold1']},
 {id:'heat1', cat:'abi', group:'耐热', n:'耐热一级',   ic:'🔥', c:5,  hot:0.35, req:[]},
 {id:'heat2', cat:'abi', group:'耐热', n:'耐热二级',  ic:'🔥', c:10, hot:0.40, req:['heat1']},
 {id:'drug1', cat:'abi', group:'抗药性', n:'抗药性一级', ic:'💊', c:8,  drug:0.30, req:[]},
 {id:'drug2', cat:'abi', group:'抗药性', n:'抗药性二级', ic:'💊', c:15, drug:0.35, req:['drug1'], systemLevel:5},
 {id:'hard1', cat:'abi', group:'基因强化', n:'基因强化一级', ic:'🔒', c:7,  harden:0.25, req:[]},
 {id:'hard2', cat:'abi', group:'基因强化', n:'基因强化二级', ic:'🔒', c:14, harden:0.30, req:['hard1'], systemLevel:4},
 {id:'reco',  cat:'abi', group:'基因强化', n:'基因重组', ic:'🧬', c:12, mut:-0.01, dna:0.3, req:['hard1'], systemLevel:3},
 {id:'immune1',cat:'abi',group:'免疫适应',n:'免疫适应一级',ic:'🧩',c:8,immune:0.20,req:[],systemLevel:3},
 {id:'immune2',cat:'abi',group:'免疫适应',n:'免疫适应二级',ic:'🧩',c:14,immune:0.25,req:['immune1'],systemLevel:5},
 {id:'immune3',cat:'abi',group:'免疫适应',n:'免疫适应三级',ic:'🧩',c:16,immune:0.20,req:['immune2'],systemLevel:5},
 {id:'env',   cat:'abi', group:'综合适应', n:'环境适应', ic:'🌍', c:9,  cold:0.15, hot:0.15, arid:0.2, req:['cold1','heat1']},
 {id:'arid1', cat:'abi', group:'耐旱', n:'耐旱一级',   ic:'🏜️', c:6,  arid:0.35, req:[]},
 {id:'arid2', cat:'abi', group:'耐旱', n:'耐旱二级',  ic:'🏜️', c:11, arid:0.40, req:['arid1'], systemLevel:3}
];

if (typeof CovidGame !== 'undefined') NODES = NODES.concat(CovidGame.nodes);
if (typeof DemonGame !== 'undefined') NODES = NODES.concat(DemonGame.nodes);
function scenarioNode(s,n){return ['covid','demon'].includes(s.pid) ? n.scenario===s.pid : !n.scenario;}

function newGame(pid, startIdx, diff) {
  var p = PATHOGENS[pid];
  if (diff !== 'easy' && diff !== 'hard') diff = 'normal';
  var rules = campaignRules(pid, diff);
  var cs = MAPDATA.countries.map(function(c, i){
    return { i:i, n:c.n, pop:c.pop, cl:c.cl, w:c.w, hc:c.hc, air:c.air, sea:c.sea, x:c.c[0], y:c.c[1], nb:c.nb,
             inf:0, recovered:0, uniqueInfected:0, dead:0, everInf:false, firstCaseAt:null, reportedAt:null, responseLevel:0,
             responseSampleDay:0, responseSampleCases:0, recentGrowth:0, waterReservoir:0, localEventAmounts:{}, localEventDays:{},
             airC:false, seaC:false, landC:false, storyClosure:false, mil:0 };
  });
  var s = {
    pid:pid, p:p, balanceVersion:2, day:0, dna:pid === 'demon' ? rules.points : rules.openingDna, dnaEarned:0, infectionRewarded:1, dnaBubbleReserve:6, lateDnaEarned:0, mortalityRewarded:0, purchasedEvolutions:0, systemLevel:1, speed:1, phase:'play',
    started:false, over:false, win:false, resultKind:null, cure:0, cureOn:false, storyResearchPace:1, originType:'human', firstHumanCase:false,
    inf:0, recovered:0, uniqueInfected:0, reinfections:0, dead:0, cs:cs, mods:{inf:0,sev:0,let:0,cold:0,hot:0,arid:0,drug:0,harden:0,mut:0,air:0,sea:0,dna:0,immune:0},
    owned:{}, purchasedEffects:{}, evolutionPurchases:[], news:[], responseReports:[], blockedEvents:0, mapRewardIndex:0, ctryCount:0, reportedCount:0, totalPop:0,
    flash:[], mil:{}, peakShare:0, closedCount:0, bubbles:[], bubbleProgress:{dna:0,bio:0}, evolutionObservations:[], routeEvents:[],
    pathwayTotals:{air:0,water:0,livestock:0,rodent:0,insect:0,blood:0}, localTransmissionEvents:[], globalEmergency:false,
    name:'未知病原体', pendingName:'', named:false, nextUpgradeDiscount:0, diff:diff, rules:rules,
    strategy: typeof GameStrategy !== 'undefined' ? GameStrategy.createRun() : null
  };
  cs.forEach(function(c){ s.totalPop += c.pop; });
  if (typeof startIdx === 'number') startOne(s, startIdx);
  return s;
}

function startOne(s, idx) {
  if (s.started) return;
  s.started = true;
  s.motherCountry = idx;
  s.phase = 'play';
  if (s.pid === 'covid') { CovidGame.initialize(s); return; }
  if (s.pid === 'demon') { DemonGame.initialize(s); return; }
  var openingNode=NODES.find(function(n){return n.id===(s.originType==='animal'?'live1':'air1');});
  creditDna(s,Math.max(0,nodeCost(s,openingNode)-s.dna));
  if (s.originType !== 'animal') introduceFirstCase(s);
  else { s.animalExposure = 0; s.spilloverThreshold = 0.75 + Math.random() * 0.75; }
}

function introduceFirstCase(s) {
  if (s.firstHumanCase || s.over || !s.started) return;
  var c = s.cs[s.motherCountry];
  c.inf = 1; c.uniqueInfected = 1;
  c.everInf = true;
  c.firstCaseAt = s.day;
  c.responseSampleDay = s.day; c.responseSampleCases = 1;
  s.inf = 1; s.uniqueInfected = 1;
  s.ctryCount = 1;
  s.firstHumanCase = true;
  s.evolutionObservations.forEach(function(observation){
    if (observation.awaitingFirstCase) {
      observation.before = observationCounts(s);
      observation.pathwayBefore = observation.pathway ? s.pathwayTotals[observation.pathway] : 0;
      observation.start = s.day;
      observation.awaitingFirstCase = false;
    }
  });
}

function pushFlash(s, tag, title, body, priority, kind) {
  var bulletin = {tag:tag, title:title, body:body, priority:!!priority, kind:kind || 'bulletin', day:Math.floor(s.day)};
  if (s.flash.some(function(item){ return item.tag === tag && item.title === title && item.body === body; })) return;
  if (bulletin.kind === 'news') {
    var pendingNews = s.flash.filter(function(item){ return item.kind === 'news'; });
    if (pendingNews.length >= 3) s.flash.splice(s.flash.indexOf(pendingNews[0]), 1);
    if (s.flash.length < 7) s.flash.push(bulletin);
    return;
  }
  if (priority && s.flash.length >= 7) {
    var stale = s.flash.findIndex(function(item){ return item.kind === 'news'; });
    if (stale < 0) stale = s.flash.findIndex(function(item){ return !item.priority; });
    s.flash.splice(stale < 0 ? 0 : stale, 1);
  }
  var before = s.flash.findIndex(function(item){ return priority ? !item.priority : item.kind === 'news'; });
  s.flash.splice(before < 0 ? s.flash.length : before, 0, bulletin);
  if (s.flash.length > 7) s.flash.pop();
}

function once(s, key, fn) {
  if (s.mil[key]) return;
  s.mil[key] = 1;
  fn();
}

function addNews(s, t, broadcast) {
  s.news.unshift('第 ' + Math.floor(s.day) + ' 天 · ' + t);
  if (s.news.length > 12) s.news.pop();
  s.newsDirty = true;
  if (broadcast !== false) pushFlash(s, s.demon?'深夜广播':'疫情动态', '第 ' + Math.floor(s.day) + ' 天', t, false, 'news');
}

function reportResponse(s, agency, title, detail) {
  s.responseReports.push({day:Math.floor(s.day), agency:agency, title:title, detail:detail});
  addNews(s, agency + ' · ' + title, false);
  pushFlash(s, agency, title, detail || '', true);
}

function creditDna(s, amount) {
  if (amount <= 0) return;
  s.dna += amount;
  s.dnaEarned += amount;
}

// 首次感染才产生新资源；对数奖励让开局可成长，同时限制后期通胀。
function awardInfectionDna(s) {
  var reached = Math.max(1,s.uniqueInfected);
  if (reached <= s.infectionRewarded) return;
  var progress = 12 * Math.log10((1+reached)/(1+s.infectionRewarded));
  s.infectionRewarded = reached;
  creditDna(s, progress * (1+s.mods.dna) * s.p.dna);
  s.dnaBubbleReserve += progress * 1.2;
}
// 全球对抗阶段的有限补给：持续病例支持适应，新的死亡进度支持终局进化。
// 与首次感染奖励分账；同一死亡进度不重复发放，也不能靠无限等待刷满进化树。
function awardLateDna(s, dt) {
  if (!s.started || !s.firstHumanCase || s.over || !(dt > 0)
      || s.uniqueInfected/s.totalPop < 0.5 || s.inf < 1) return;
  var living = Math.max(1,s.totalPop-s.dead);
  var activeShare = s.inf/living;
  var sustained = activeShare >= 0.005
    ? Math.min(120-s.lateDnaEarned, dt*(0.12+0.36*Math.min(1,activeShare/0.25))) : 0;
  sustained = Math.max(0,sustained);
  s.lateDnaEarned += sustained;
  var mortality = bound(s.dead/s.totalPop,0,WORLD_DEATH_TARGET);
  var progress = Math.max(0,mortality-s.mortalityRewarded)*80;
  s.mortalityRewarded = Math.max(s.mortalityRewarded,mortality);
  var reward = sustained + progress;
  creditDna(s,reward*0.7);
  s.dnaBubbleReserve += reward*0.3;
}
function reserveDnaBubble(s, desired) {
  var value = Math.min(desired,Math.floor(s.dnaBubbleReserve + 1e-9));
  if (value < 1) return 0;
  s.dnaBubbleReserve = Math.max(0,s.dnaBubbleReserve-value);
  return value;
}
function researchCapacity(s) {
  var severity = stats(s).sev;
  var total = 0, available = 0;
  s.cs.forEach(function(c){
    var weight = 0.25+c.hc;
    total += c.pop*weight;
    available += Math.max(0,c.pop-c.dead-c.inf*bound(severity/60,0,0.85))*weight;
  });
  // 人员与协作供应网络同时受损，仍保留幸存团队的最低研发能力。
  return bound(Math.pow(available/Math.max(1,total),2),0.015,1);
}
function victoryReached(s) {
  return s.dead/s.totalPop >= WORLD_DEATH_TARGET && s.ctryCount === s.cs.length;
}

function transportClosed(c, mode) {
  return !!(c.storyClosure || c[mode + 'C']);
}

function countryIsolated(c) {
  return transportClosed(c, 'air') && transportClosed(c, 'sea') && transportClosed(c, 'land');
}

function routeOpen(s, src, dst, mode) {
  if (!src || !dst || src.i === dst.i || transportClosed(src, mode) || transportClosed(dst, mode)) return false;
  if (mode === 'air' || mode === 'sea') return src[mode] > 0 && dst[mode] > 0;
  return mode === 'land' && src.nb.indexOf(dst.i) >= 0;
}

function strategyContext(s) {
  var reported = s.cs.filter(function(c){ return c.reportedAt !== null; }).sort(function(a, b){
    if (a.i === s.motherCountry) return -1;
    if (b.i === s.motherCountry) return 1;
    return b.inf - a.inf || a.i - b.i;
  });
  var purchases = s.evolutionPurchases || [];
  var purchasedIds = new Set(purchases.map(function(p){ return p.id; }));
  return {day:s.day, over:s.over, win:s.win, resultKind:s.resultKind, diff:s.diff, reason:s.reason || '',
    cure:s.cure, cureOn:s.cureOn, cureRate:s.cureRate || 0, motherHealth:motherHealth(s), systemLevel:s.systemLevel,
    reportIds:reported.map(function(c){ return c.i; }),
    isolatedIds:s.cs.filter(countryIsolated).map(function(c){ return c.i; }),
    countries:s.cs, motherCountry:s.motherCountry, caseCount:s.inf, deathCount:s.dead, reportedCases:reported.reduce(function(sum,c){ return sum+c.inf; },0), globalEmergency:!!s.globalEmergency,
    responseEligibleIds:s.cs.filter(function(c){ return c.responseLevel >= 2 && c.inf >= countryResponseThreshold(c,2) && c.recentGrowth > 0; }).map(function(c){ return c.i; }),
    emergencyEligibleIds:s.cs.filter(function(c){ return c.responseLevel >= 3 && c.inf >= countryResponseThreshold(c,3) && c.recentGrowth > 0; }).map(function(c){ return c.i; }), coverage:s.totalPop ? s.uniqueInfected / s.totalPop : 0,
    purchases:purchases.map(function(p){ return Object.assign({}, p); }),
    observedEvolutions:NODES.filter(function(n){ return s.owned[n.id]; }).map(function(n){
      return {id:n.id, cat:n.cat, name:n.n, automatic:!purchasedIds.has(n.id)};
    })};
}

function applyStrategyEffects(s, effects) {
  (effects || []).forEach(function(effect){
    if (effect.type === 'closure') {
      effect.ids.forEach(function(id){ if (s.cs[id]) s.cs[id].storyClosure = !!effect.closed; });
      s.storyRoutesChanged = true;
    } else if (effect.type === 'research') {
      s.storyResearchPace = effect.pace;
      if (effect.start && !s.cureOn) {
        s.cureOn = true; s.named = true; s.name = s.pendingName || '余晖';
        reportResponse(s, '世界卫生组织', '联合研究启动，病原体正式定名',
          '病原体定名为「' + s.name + '」。' + (effect.reason || '联合应对团队开始研发。'));
      }
    } else if (effect.type === 'response') {
      var level = Math.max(1, Math.min(3, Math.floor(effect.level)));
      if (Number.isFinite(level)) effect.ids.forEach(function(id){
        var c = s.cs[id];
        if (c && c.everInf) c.responseLevel = Math.max(c.responseLevel, level);
      });
    } else if (effect.type === 'bulletin') reportResponse(s, effect.agency, effect.title, effect.body);
    else if (effect.type === 'news') addNews(s, effect.text);
  });
}

function awardMapRewards(s) {
  var reward = MAP_REWARDS[s.mapRewardIndex];
  while (reward && s.ctryCount * 100 >= s.cs.length * reward.coverage) {
    creditDna(s, reward.points);
    addNews(s, '达到地图里程碑 ' + reward.coverage + '%，获得 ' + reward.points + ' 点基因点数。',false);
    s.mapRewardIndex++;
    reward = MAP_REWARDS[s.mapRewardIndex];
  }
}

function canUpgradeSystem(s) {
  var next = nextSystemTier(s);
  return s.started && !s.over && !!next && s.dnaEarned >= next.points && s.purchasedEvolutions >= next.evolutions;
}

function upgradeSystem(s) {
  if (!canUpgradeSystem(s)) return false;
  s.systemLevel++;
  addNews(s, '瘟疫母体升至 ' + s.systemLevel + ' 级。',false);
  return true;
}

function motherStatus(s) {
  if (s.over && !s.win) return {health:0, source:'失守'};
  var health = 100 - s.cure;
  var source = !s.firstHumanCase ? '动物宿主' : (s.cureOn ? '解药进度' : '稳定');
  return {health:Math.max(0, Math.min(100, health)), source:source};
}

function motherHealth(s) {
  return motherStatus(s).health;
}

function stats(s) {
  if(s.demon)return DemonGame.stats(s);
  var m = s.mods, p = s.p;
  return {
    inf: (p.inf + m.inf) * (typeof GameResearch==='undefined'?1:Math.pow(1.06,GameResearch.count(s,'tra'))),
    sev: p.sev + m.sev,
    let: (m.let > 0 ? p.let + m.let : 0)+(typeof GameResearch==='undefined'?0:GameResearch.count(s,'sym')*.25),
    mut: Math.max(0.001, p.mut + m.mut)
  };
}

function ownedNode(s, id){ return !!s.owned[id]; }

function nodeCost(s, node) {
  if(node.scenario==='demon')return node.c;
  return Math.max(1, Math.round(node.c * s.rules.costMul) - (s.nextUpgradeDiscount || 0));
}

function nodeSystemLevel(node) {
  return node.systemLevel || (node.req.length ? 2 : 1);
}

function nodeUnlocked(s, node) {
  return s.systemLevel >= nodeSystemLevel(node);
}

function publicResearchPressure(s) {
  var cases = s.cs.reduce(function(sum,c){ return sum+(c.reportedAt !== null ? c.inf : 0); },0);
  return 1 + Math.min(1.4,(s.reportedCount || 0)/50) * cases/(cases+500000);
}
function curePace(s) {
  var abilitySlow = typeof GameResearch==='undefined'?1:Math.pow(.95,GameResearch.abilities(s));
  var latePressure = s.cure >= 45 ? (s.rules.latePressure || 1) : 1;
  var emergencyPressure = s.globalEmergency ? 1 + GLOBAL_EMERGENCY_CURE_BONUS : 1;
  return abilitySlow * s.rules.cureMul * latePressure * emergencyPressure * (1 + countryResponseSummary(s).bonus) * (s.storyResearchPace || 1) * publicResearchPressure(s);
}

function countryResponseSummary(s) {
  var counts = [0, 0, 0, 0], total = 0;
  s.cs.forEach(function(c){
    var level = c.responseLevel || 0;
    counts[level]++;
    total += COUNTRY_RESPONSES[level].bonus;
  });
  return {counts:counts, bonus:total / Math.max(1, s.cs.length)};
}

function countryResponseThreshold(c, level) {
  var response = countryTransmissionProfile(c).response;
  return level === 1 ? Math.ceil(40+(1-response)*210) : level === 2 ? Math.ceil(1000+(1-response)*1500) : Math.max(10000,Math.ceil(Math.min(100000,c.pop*0.005)*(1.3-response*0.3)));
}
function nextCountryResponse(s, c) {
  if (!c.everInf || c.responseLevel >= 3) return null;
  var nextLevel = (c.responseLevel || 0) + 1;
  var profile = countryTransmissionProfile(c);
  var threshold = countryResponseThreshold(c,nextLevel);
  var since = nextLevel === 1 ? c.firstCaseAt : c.reportedAt;
  var waitDays = Math.ceil(nextLevel === 1 ? 2+(1-profile.response)*4 : nextLevel === 2 ? 5+(1-profile.response)*6 : 10+(1-profile.response)*8);
  var day = (Number.isFinite(since) ? since : s.day)+waitDays;
  var growth = c.recentGrowth > 0 || (nextLevel === 3 && c.dead >= 100);
  return {level:nextLevel,day:day,threshold:threshold,ready:c.inf >= threshold && s.day >= day && growth,
    condition:'当前病例至少 ' + Math.ceil(threshold).toLocaleString('zh-CN') + '，' + (nextLevel === 1 ? '出现病例至少 ' : '公开通报至少 ') + waitDays + ' 天' + '且持续增长'};
}
function advanceCountryResponses(s) {
  if (!s.started || s.over) return;
  s.cs.forEach(function(c){
    if (!c.everInf) return;
    if (!Number.isFinite(c.firstCaseAt)) c.firstCaseAt = s.day;
    if (s.day - c.responseSampleDay >= 3) {
      c.recentGrowth = (c.inf - c.responseSampleCases) / Math.max(1, s.day - c.responseSampleDay);
      c.responseSampleCases = c.inf; c.responseSampleDay = s.day;
    }
    var next = nextCountryResponse(s, c);
    while (next && next.ready) {
      c.responseLevel = next.level;
      if (next.level === 1) {
        c.reportedAt = s.day; s.reportedCount++;
        var detail = '当地病例已达 ' + Math.floor(c.inf).toLocaleString('zh-CN') + ' 例，卫生部门已开始监测。';
        if (s.reportedCount === 1 || s.reportedCount % 10 === 0) reportResponse(s,c.n + '卫生部门','规模疫情被发现 · 已有 ' + s.reportedCount + ' 国公开通报',detail);
        else s.responseReports.push({day:Math.floor(s.day),agency:c.n+'卫生部门',title:'规模疫情公开通报',detail:detail});
      } else {
        var effect = next.level === 2 ? '病例继续增长，当地加强病例排查与接触管理。' : '规模疫情持续恶化，当地加强应急防控。';
        if (!s.mil['country-response-'+next.level] || s.reportedCount % 10 === 0) reportResponse(s,c.n+'卫生部门',COUNTRY_RESPONSES[next.level].name+'已生效',effect);
        s.mil['country-response-'+next.level] = 1;
      }
      next = nextCountryResponse(s,c);
    }
  });
}

function nodeLockReason(s, node, cost) {
  if (!nodeUnlocked(s, node)) return 'tier';
  if (!s.started) return 'start';
  if (s.originType === 'animal' && !s.firstHumanCase
      && (node.cat === 'sym' || (node.cat === 'tra' && node.group !== '动物接触' && node.group !== '虫媒传播'))) return 'human-case';
  if(s.demon){const reason=DemonGame.pactLock(s,node);if(reason)return reason;}
  for (var i = 0; i < node.req.length; i++) {
    if (!ownedNode(s, node.req[i])) return 'prerequisite';
  }
  if(s.demon&&DemonGame.lock(s,node))return 'prerequisite';
  return s.dna < cost ? 'points' : '';
}

function canBuy(s, node) {
  return scenarioNode(s,node) && !s.over && !ownedNode(s, node.id) && !nodeLockReason(s, node, nodeCost(s, node));
}

function storyHospitalized(s) {
  if (s.covid) return s.covid.cs.reduce((a,c)=>a+c.g.reduce((b,g)=>b+g.h+g.c,0),0);
  var burden = bound((stats(s).sev-1)*0.012 + stats(s).let*0.008,0,0.65);
  return Math.floor(s.cs.reduce(function(sum,c){ return sum+c.inf*burden; },0));
}

function observationCounts(s) {
  return [Math.round(s.inf), storyHospitalized(s), Math.round(s.dead), Math.round(s.recovered)];
}

function evolutionEffectText(node, s) {
  if(node.scenario==='covid')return node.desc;
  if(node.scenario==='demon')return DemonGame.effectText(node);
  if (s && s.purchasedEffects[node.id]) return s.purchasedEffects[node.id];
  var effects = [];
  if (node.pathway) effects.push(PATHWAYS[node.pathway].description);
  if (node.inf) effects.push('传染 +' + node.inf);
  if (node.sev) effects.push('严重 +' + node.sev);
  if (node.let) effects.push('致死 +' + (node.let + (s && !s.mods.let && !ownedNode(s, node.id) ? s.p.let : 0)));
  if (node.cold) effects.push('提升寒冷地区适应');
  if (node.hot) effects.push('提升炎热地区适应');
  if (node.arid) effects.push('提升干旱地区适应');
  if (node.drug) effects.push('提高抗药性');
  if (node.harden) effects.push('增加解药研发难度');
  if (node.air) effects.push('提高空港通道属性');
  if (node.sea) effects.push('提高海港通道属性');
  if (node.mut) effects.push(node.mut < 0 ? '降低自发突变概率' : '提高自发突变概率');
  if (node.immune) effects.push('增加康复接触池中的后续再感染机会，保留现有免疫保护；不即时增加病例');
  if (node.dna) effects.push('提高首次感染的 DNA 收益');
  effects.push(node.cat==='tra'?'传播额外提高6%':node.cat==='sym'?'康复速度降低6%，致死属性额外+0.25':'研发速度降低5%（叠乘）');
  return effects.join(' · ');
}

function pathwayDaily(s, pathway) {
  return s.cs.reduce(function(sum,c){
    if (c.inf <= 0) return sum;
    var component = transmissionSnapshot(s,c).components.find(function(p){ return p.id === pathway; });
    return sum + (component ? component.daily : 0);
  },0);
}

function transmissionRateText(value) {
  if (!(value > 0)) return '0';
  if (value < 0.001) return '<0.001';
  if (value < 1) return value.toFixed(value < 0.01 ? 3 : 2);
  if (value < 10000) return String(+value.toFixed(1));
  if (value < 1e8) return (value / 1e4).toFixed(1) + '万';
  return (value / 1e8).toFixed(2) + '亿';
}
function evolutionDailyPreview(s) {
  // 同一病例数、地区和防护下比较即时速率。
  return s.cs.reduce(function(sum,c){ return sum + (c.inf > 0 ? transmissionSnapshot(s,c).dailyNew : 0); },0);
}

function closeEvolutionObservations(s) {
  s.evolutionObservations.forEach(function(observation){
    if (!observation.awaitingFirstCase && !observation.after && (s.over || (!s.covid && !s.demon && s.day >= observation.start + EVOLUTION_OBSERVATION_DAYS))) {
      observation.after = observationCounts(s);
      observation.end = s.day;
      if (observation.pathway) {
        observation.pathwayAdded = Math.max(0,s.pathwayTotals[observation.pathway]-observation.pathwayBefore);
        observation.dailyAfter = pathwayDaily(s,observation.pathway);
      }
      var change = observation.after[0] - observation.before[0];
      var deaths = observation.after[2] - observation.before[2];
      var elapsed = Math.max(0,(s.covid||s.demon) ? s.day-observation.start : Math.min(EVOLUTION_OBSERVATION_DAYS,s.day-observation.start));
      addNews(s,observation.name + '：' + Math.floor(elapsed) + '天' + (observation.pathway ? '新增 ' + transmissionRateText(observation.pathwayAdded) + '，' : s.covid ? '进化后记录（含同期防控与其他变化），' : '观察，')
        + '当前感染 ' + (change >= 0 ? '+' : '−') + transmissionRateText(Math.abs(change)) + (deaths > 0 ? '，死亡 +' + transmissionRateText(deaths) : '') + '。', false);
    }
  });
  var completed = 0;
  s.evolutionObservations = s.evolutionObservations.filter(function(record){
    return !!s.covid || !!s.demon || !record.after || ++completed <= EVOLUTION_OBSERVATION_LIMIT;
  });
}

function buyNode(s, id) {
  var node = null;
  for (var i = 0; i < NODES.length; i++) if (NODES[i].id === id) node = NODES[i];
  if (!node || !canBuy(s, node)) return false;
  var beforeImpact = typeof GameEvolution!=='undefined'?GameEvolution.preview(s):null;
  var effect = evolutionEffectText(node, s);
  var pathwayBefore = node.pathway ? s.pathwayTotals[node.pathway] : 0;
  var dailyBefore = node.pathway ? pathwayDaily(s,node.pathway) : 0;
  var speedBefore = node.pathway ? evolutionDailyPreview(s) : null;
  s.dna -= nodeCost(s, node);
  s.nextUpgradeDiscount = 0;
  s.owned[node.id] = 1;
  s.purchasedEffects[node.id] = effect;
  if (!s.evolutionPurchases.some(function(p){return p.id === node.id;})) s.purchasedEvolutions++;
  s.evolutionPurchases.push({id:node.id, cat:node.cat, name:node.n, day:s.day});
  var m = s.mods;
  m.inf += node.inf || 0; m.sev += node.sev || 0; m.let += node.let || 0;
  m.cold += node.cold || 0; m.hot += node.hot || 0; m.arid += node.arid || 0;
  m.drug += node.drug || 0; m.harden += node.harden || 0; m.mut += node.mut || 0;
  m.air += node.air || 0; m.sea += node.sea || 0;
  if (node.dna) m.dna += node.dna;
  if (node.immune) m.immune += node.immune;
  if (s.covid) CovidGame.evolve(s,node);
  if (s.demon) DemonGame.evolve(s,node);
  var observe = !!s.covid || !!s.demon || node.cat === 'tra' || node.cat === 'sym';
  var speedAfter = node.pathway ? evolutionDailyPreview(s) : null;
  if (observe) {
    s.evolutionObservations.unshift({name:node.n, effect:effect, purchasedAt:s.day, start:s.day, before:observationCounts(s), awaitingFirstCase:!s.firstHumanCase,
      pathway:node.pathway || null, pathwayBefore:pathwayBefore, dailyBefore:dailyBefore,
      dailyAfter:node.pathway ? pathwayDaily(s,node.pathway) : null, speedBefore:speedBefore, speedAfter:speedAfter});
  }
  var feedback = (s.covid||s.demon) ? '：进化生效，持续记录后续传播与病程变化。' : observe ? '：进化生效，开始8天观察。' : '：进化完成。';
  if (node.pathway === 'water') feedback = '：水源积累加快，新增将逐步提速。';
  else if (node.pathway) feedback = '：新增速率 ' + transmissionRateText(speedBefore) + '→' + transmissionRateText(speedAfter) + '/天。';
  if (observe && !s.firstHumanCase) feedback = '：动物传播已增强，人群传播在首例出现后生效。';
  // Keep evolution notes in the data log, while the direct response is the
  // matched sound and map animation rather than an interrupting news toast.
  addNews(s,node.n + feedback, false);
  if(beforeImpact)GameEvolution.record(s,node,beforeImpact);
  return true;
}

// 以下地区系数、季节和接触网络均为本作的虚构平衡参数，不代表现实风险。
var PATHWAYS = {
  air:{name:'空气传播',ic:'💨',color:'#b7dfff',description:'持续的本地增长，聚居场景更明显；人群防护会削弱效果。'},
  water:{name:'水源传播',ic:'💧',color:'#60d9ee',description:'本地环境负荷逐步积累，消退也有滞后；清洁措施会加快消退。'},
  livestock:{name:'牲畜接触',ic:'🐄',color:'#dfb77d',description:'乡野接触网络内增长，随着该网络被覆盖，边际效果下降。'},
  rodent:{name:'鼠类接触',ic:'🐀',color:'#b8a5e2',description:'聚居区域形成局部接触链；与牲畜网络的地区适配不同。'},
  insect:{name:'虫媒传播',ic:'🦟',color:'#bada7b',description:'随本局季节窗口起伏，寒冷与干旱场景的窗口较弱。'},
  blood:{name:'血液传播',ic:'🩸',color:'#f28b9b',description:'有限接触网络带来早期局部增长，病例扩大后逐渐饱和，处置措施会明显削弱它。'}
};
function bound(value, low, high) { return Math.max(low, Math.min(high, value)); }
function countryTransmissionProfile(c) {
  var urban = bound(0.30 + (c.w || 0) * 0.13 + (c.air || 0) * 0.08, 0.25, 0.90);
  var water = bound(0.46 + (c.sea || 0) * 0.10 + (c.cl === 'hot' ? 0.12 : 0) - (c.cl === 'arid' ? 0.22 : 0), 0.18, 0.85);
  var rural = bound(1.05 - urban * 0.65 + Math.min(5, (c.nb || []).length) * 0.025, 0.30, 0.95);
  var vector = c.cl === 'hot' ? 0.90 : c.cl === 'temp' ? 0.65 : c.cl === 'arid' ? 0.30 : 0.20;
  var care = bound(c.hc || 0, 0, 1);
  var response = bound(0.25+care*0.55+(c.w || 0)*0.07,0.20,0.95);
  var hygiene = bound(0.22+care*0.50+(c.w || 0)*0.08,0.20,0.92);
  var fits = {air:0.45 + urban, water:0.30 + water, livestock:0.35 + rural,
    rodent:0.35 + urban, insect:0.25 + vector, blood:0.95 - care * 0.35};
  var ranked = Object.keys(fits).sort(function(a,b){ return fits[b] - fits[a]; });
  return {fits:fits, urban:urban, water:water, rural:rural, vector:vector, care:care, response:response, hygiene:hygiene,
    summary:'本局地区参数：' + PATHWAYS[ranked[0]].name + '、' + PATHWAYS[ranked[1]].name + '适配较高；空港 ' + c.air + ' / 海港 ' + c.sea + ' / 邻区 ' + (c.nb || []).length + '。'};
}
function pathwayPowers(s) {
  var powers = {air:0,water:0,livestock:0,rodent:0,insect:0,blood:0};
  NODES.forEach(function(n){ if (n.pathway && s.owned[n.id]) powers[n.pathway] += n.power; });
  return powers;
}
// 虚构游戏暴露进度：每局只抽一次阈值，避免刷新率改变事件概率。
function animalSpilloverRate(s) {
  var profile = countryTransmissionProfile(s.cs[s.motherCountry]);
  var powers = pathwayPowers(s);
  var base = (0.08 + profile.rural * 0.08 + profile.vector * 0.035) * (1-profile.hygiene*0.35);
  var evolved = powers.livestock * profile.fits.livestock
    + powers.rodent * profile.fits.rodent + powers.insect * profile.fits.insect;
  return base * (1 + evolved * 0.12);
}
function sourceTransportPressure(c) {
  // 运输量受当前源病例规模约束，单个病例不能按成熟疫情的频率向外播种。
  return c.inf >= 1 ? c.inf / (c.inf + 750) : 0;
}
function remainingNaive(c) { return Math.max(0,c.pop-c.inf-(c.recovered || 0)-c.dead); }
function immunityBreakthrough(s) { return bound(s.mods.immune || 0,0,0.65); }
function healthcareLoad(c) { return bound(c.inf/Math.max(20,c.pop*0.025),0,1); }
function recoveryRate(c,s) {
  var severe = s ? stats(s).let : 0;
  return (s&&typeof GameResearch!=='undefined'?Math.pow(.94,GameResearch.count(s,'sym')):1)*(0.020 + bound(c.hc || 0,0,1)*0.006*(1-healthcareLoad(c)*0.5)) / (1+Math.max(0,severe-10)*0.08);
}
function localDeathRate(s,c) {
  var lethal = stats(s).let;
  if (!(lethal > 0)) return 0;
  var load = healthcareLoad(c), care = bound(c.hc || 0,0,1)*(1-load*0.55);
  return lethal*BAL.deathCoef*(1-care*0.55)*(1+load*0.35);
}
function applyLocalCases(s,c,amount) {
  var naive = remainingNaive(c), eligibleRecovered = (c.recovered || 0) * immunityBreakthrough(s);
  var pool = naive + eligibleRecovered;
  var added = Math.max(0,Math.min(amount,pool));
  if (!added || !pool) return {total:0,first:0,reinfected:0};
  var first = Math.min(naive,added * naive/pool);
  var reinfected = Math.min(c.recovered || 0,added-first);
  c.inf += first+reinfected; c.recovered = Math.max(0,(c.recovered || 0)-reinfected);
  c.uniqueInfected = c.inf+c.recovered+c.dead;
  s.reinfections += reinfected;
  return {total:first+reinfected,first:first,reinfected:reinfected};
}

function transmissionSnapshot(s, c) {
  if(s.covid)return CovidGame.snapshot(s,c);
  if(s.demon)return DemonGame.snapshot(s,c);
  var profile = countryTransmissionProfile(c), powers = pathwayPowers(s), st = stats(s);
  var naive = remainingNaive(c), eligibleRecovered = (c.recovered || 0) * immunityBreakthrough(s);
  var susceptible = naive + eligibleRecovered;
  var remaining = c.pop > 0 ? bound(susceptible / Math.max(1,c.pop-c.dead), 0, 1) : 0;
  var care = 1 - profile.care * 0.45 * (1 - Math.min(1, s.mods.drug) * 0.65);
  var common = climateF(s, c) * care * Math.pow(remaining, 1.1);
  var response = c.responseLevel || 0;
  var localDefense = [1,0.99,0.80,0.58][response];
  var baseline = c.inf * BAL.r0 * st.inf * 1.5 * common * localDefense;
  var dormant = !s.started || !s.firstHumanCase || s.over;
  var components = Object.keys(PATHWAYS).map(function(id){
    var fit = profile.fits[id], power = powers[id], daily = 0;
    if (id === 'air') daily = c.inf * 0.006 * power * fit * [1,0.98,0.66,0.40][response];
    if (id === 'water') daily = (c.waterReservoir || 0) * 0.012 * fit * [1,1,0.80,0.60][response];
    if (id === 'livestock') daily = c.inf * 0.006 * power * fit / (1 + c.inf / Math.max(1, c.pop * profile.rural * 0.20)) * [1,1,0.85,0.65][response];
    if (id === 'rodent') daily = c.inf * 0.006 * power * fit / (1 + c.inf / Math.max(1, c.pop * profile.urban * 0.15)) * [1,1,0.78,0.55][response];
    if (id === 'insect') {
      var season = 0.12 + 0.88 * Math.max(0, Math.sin((s.day + (c.y < 0 ? 60 : 0)) * Math.PI / 90));
      fit *= season;
      daily = c.inf * 0.008 * power * fit * [1,1,0.88,0.72][response];
    }
    if (id === 'blood') daily = c.inf * 0.008 * power * fit / (1 + c.inf / Math.max(30, c.pop * 0.003)) * [1,0.98,0.50,0.22][response];
    var hygieneFactor = {air:0,water:0.45,livestock:0.18,rodent:0.30,insect:0.10,blood:0.45}[id];
    daily *= 1-profile.hygiene*hygieneFactor;
    return {id:id,name:PATHWAYS[id].name,daily:dormant || !power ? 0 : Math.max(0,daily * common),fit:fit,active:power > 0};
  });
  if (dormant) baseline = 0;
  var dailyNew = baseline + components.reduce(function(sum,p){ return sum+p.daily; },0);
  var cap = Math.min(susceptible, c.inf * 0.65);
  if (dailyNew > cap && dailyNew > 0) {
    var scale = cap / dailyNew; baseline *= scale;
    components.forEach(function(p){ p.daily *= scale; }); dailyNew = cap;
  }
  var dailyRecovered = dormant ? 0 : c.inf * recoveryRate(c,s);
  var dailyDeaths = dormant ? 0 : c.inf * localDeathRate(s,c);
  var dailyReinfection = susceptible > 0 ? dailyNew * eligibleRecovered/susceptible : 0;
  return {baselineDaily:baseline,dailyNew:dailyNew,growthRate:c.inf > 0 ? dailyNew/c.inf : 0,
    dailyRecovered:dailyRecovered,dailyDeaths:dailyDeaths,dailyReinfection:dailyReinfection,
    netDaily:dailyNew-dailyRecovered-dailyDeaths,components:components,transportPressure:sourceTransportPressure(c)};
}
function recordLocalTransmission(s, c, component, amount) {
  if (!(amount > 0)) return;
  s.pathwayTotals[component.id] += amount;
  c.localEventAmounts[component.id] = (c.localEventAmounts[component.id] || 0) + amount;
  if (c.localEventAmounts[component.id] >= 1 && s.day - (c.localEventDays[component.id] || -10) >= 3) {
    s.localTransmissionEvents.push({country:c.i,pathway:component.id,amount:c.localEventAmounts[component.id]});
    c.localEventAmounts[component.id] = 0; c.localEventDays[component.id] = s.day;
    if (s.localTransmissionEvents.length > 24) s.localTransmissionEvents.shift();
  }
  if (s.pathwayTotals[component.id] >= 1) once(s,'pathway-first-'+component.id,function(){
    addNews(s,c.n + '：' + component.name + '开始形成新增病例。');
  });
}

/* ---------- 气候适应系数 ---------- */
function climateF(s, c) {
  var m = s.mods;
  if (c.cl === 'cold') return 0.55 + Math.min(1, m.cold) * 0.45;
  if (c.cl === 'hot')  return 0.62 + Math.min(1, m.hot) * 0.38;
  if (c.cl === 'arid') return 0.58 + Math.min(1, m.arid) * 0.42;
  return 1.0;
}

function addEventCases(s, c, amount) {
  if(s.covid){CovidGame.exposure(s,c,amount);return;}
  if(s.demon){var added=Math.min(amount,Math.max(0,c.pop-c.inf-c.dead));c.inf+=added;c.uniqueInfected+=added;return;}
  var limit = Math.max(3, Math.floor(s.inf * 0.1));
  var change = applyLocalCases(s,c,Math.max(0,Math.min(amount,limit)));
  s.inf += change.total; s.recovered -= change.reinfected; s.uniqueInfected += change.first;
  return change.total;
}

function seedCountry(s, c, amount, source, mode) {
  if (source && (source.inf < 1 || !routeOpen(s, source, c, mode))) return 0;
  var add = addEventCases(s, c, Math.max(1, amount));
  if (!add) return 0;
  if (source) {
    s.routeEvents.push({from:source.i, to:c.i, mode:mode});
    if (s.routeEvents.length > 24) s.routeEvents.shift();
  }
  if (!c.everInf) {
    c.everInf = true; c.firstCaseAt = s.day;
    c.responseSampleDay = s.day; c.responseSampleCases = c.inf;
    s.ctryCount++; awardMapRewards(s);
  }
  return add;
}

function advanceInternationalResponse(s) {
  var cases = s.cs.reduce(function(sum,c){ return sum + (c.reportedAt !== null ? c.inf : 0); },0);
  if (!s.cureOn && ((s.reportedCount >= WHO_RESPONSE_COUNTRIES && cases >= WHO_RESPONSE_CASES) || (s.reportedCount > 0 && cases >= 10000))) {
    s.cureOn = true; s.named = true; s.name = s.pendingName || '余晖';
    reportResponse(s,'世界卫生组织','启动联合解药研发','已有 ' + s.reportedCount + ' 个国家公开报告规模疫情，现有报告病例超过 ' + Math.floor(cases).toLocaleString('zh-CN') + '。病原体正式定名为「' + s.name + '」。');
  }
  if (s.cureOn) [1.5,2].forEach(function(level){
    if (publicResearchPressure(s) >= level) once(s,'research-investment-'+level,function(){
      reportResponse(s,'国际卫生协调组','公开疫情扩大，研究投入增加','更多研究团队加入了解药研发。');
    });
  });
  if (!s.globalEmergency && cases >= GLOBAL_EMERGENCY_CASES && s.reportedCount >= GLOBAL_EMERGENCY_COUNTRIES) {
    s.globalEmergency = true;
    reportResponse(s,'世界卫生组织','全球联合应急启动','现有报告病例超过一百万，至少 ' + GLOBAL_EMERGENCY_COUNTRIES + ' 国公开报告规模疫情，联合解药研发速度增加 10%，并随公开疫情规模增加研究投入。');
  }
}

function tickSim(s, dt) {   // dt: 天
  if (!s.started || s.over || dt <= 0) return;
  if(s.covid){CovidGame.tick(s,dt);return;}
  if(s.demon){DemonGame.tick(s,dt);return;}
  if (s.originType === 'animal' && !s.firstHumanCase) {
    var exposure = animalSpilloverRate(s);
    var remaining = Math.max(0, s.spilloverThreshold - s.animalExposure);
    var elapsed = Math.min(dt, remaining / exposure);
    s.animalExposure += elapsed * exposure;
    s.day += elapsed;
    dt -= elapsed;
    if (s.animalExposure + 1e-10 < s.spilloverThreshold) return;
    introduceFirstCase(s);
    addNews(s, s.cs[s.motherCountry].n + '出现动物相关首例，人群传播开始。');
    if (dt <= 1e-10) return;
  }
  s.day += dt;
  var st = stats(s), m = s.mods, powers = pathwayPowers(s);
  for (var ci = 0; ci < s.cs.length; ci++) {
    var c = s.cs[ci];
    var alive = Math.max(0, c.pop - c.dead - (c.recovered || 0));
    c.inf = bound(c.inf, 0, alive);
    var existingCases = c.inf;
    var decay = 0.35 + [0,0.01,0.22,0.50][c.responseLevel || 0];
    var target = c.inf * powers.water * 0.20 / decay;
    c.waterReservoir = Math.max(0, target + ((c.waterReservoir || 0) - target) * Math.exp(-decay * dt));
    if (c.inf <= 0) continue;
    var snapshot = transmissionSnapshot(s,c);
    var proposed = snapshot.dailyNew * dt;
    var change = applyLocalCases(s,c,proposed);
    var newInf = change.total;
    if (newInf > 0) {
      var scale = proposed > 0 ? newInf/proposed : 0;
      snapshot.components.forEach(function(component){ recordLocalTransmission(s,c,component,component.daily*dt*scale); });
    }
    var recovery = recoveryRate(c,s), death = localDeathRate(s,c);
    var exited = existingCases * (1-Math.exp(-(recovery+death)*dt));
    var dd = death > 0 ? exited * (death/(recovery+death)) : 0, healed = exited-dd;
    c.inf = Math.max(0,c.inf-exited); c.recovered += healed; c.dead += dd;
    c.uniqueInfected = c.inf+c.recovered+c.dead;
  }

  // 交通工具承载现有病例；传播途径负责到达后的本地增长。
  var infList = s.cs.filter(function(c){ return c.inf > 0; });
  infList.forEach(function(src){
    var pressure = sourceTransportPressure(src);
    var seeds = Math.min(5, Math.max(1, Math.floor(Math.log10(1+src.inf))));
    src.nb.forEach(function(index){
      var dst = s.cs[index];
      if (!routeOpen(s,src,dst,'land') || dst.inf >= dst.pop * 0.9) return;
      if (Math.random() < 1-Math.exp(-BAL.kLand * pressure * dt)) seedCountry(s,dst,seeds,src,'land');
    });
    ['air','sea'].forEach(function(mode){
      if (!src[mode] || transportClosed(src,mode)) return;
      var intensity = (mode === 'air' ? BAL.kAir : BAL.kSea) * src[mode] * 0.5 * pressure;
      if (Math.random() < 1-Math.exp(-intensity * dt)) {
        var dst = pickDest(s,src,mode);
        if (dst) seedCountry(s,dst,seeds,src,mode);
      }
    });
  });

  // ---------- 解药 ----------
  var sev = st.sev;
  s.inf = 0; s.recovered = 0; s.uniqueInfected = 0;
  s.dead = 0;
  var wealth = 0;
  for (var k2 = 0; k2 < s.cs.length; k2++) {
    var x = s.cs[k2];
    s.inf += x.inf; s.recovered += x.recovered; s.uniqueInfected += x.uniqueInfected;
    s.dead += x.dead;
    if (x.w) wealth += x.pop;
  }
  var worldInfFrac = s.inf / s.totalPop;
  var worldDeadFrac = s.dead / s.totalPop;
  var shareInf = s.uniqueInfected / s.totalPop;
  if (shareInf > s.peakShare) s.peakShare = shareInf;
  var avgWealth = wealth ? (wealth / s.totalPop) : 0.4;
  awardInfectionDna(s);
  awardLateDna(s,dt);
  if (victoryReached(s)) {
    endGame(s,true,'所有国家均已受到波及，全球死亡达到 95%，人类社会崩溃。');
    return;
  }
  advanceCountryResponses(s);
  advanceInternationalResponse(s, worldInfFrac);
  if (s.cureOn) {
    var cr = BAL.cureBase * curePace(s) * (0.55 + avgWealth * 1.6)
           * (0.35 + Math.min(1.4, sev / 26))
           * (1 + worldDeadFrac * 1.6)
           * (0.65 + worldInfFrac * 1.3)
           * (1 - Math.min(0.7, m.drug * 0.45 + m.harden * 0.55))
           * (1 - s.cure / 160);
    s.researchCapacity = researchCapacity(s);
    cr *= s.researchCapacity;
    s.cureRate = cr;
    s.cure += cr * dt;
    if (s.cure >= 100) {
      s.cure = 100;
      endGame(s, false, '联合解药研发达到 100%，防治方赢得本局。');
      return;
    }
  }

  // 没有可持续病例与环境存量时，传播链会自然消退；保留完整开局思考时间。
  var environmentalLoad = s.cs.reduce(function(sum,c){ return sum+(c.waterReservoir || 0); },0);
  var growingRemnant = s.inf < 1 && s.cs.some(function(c){ return c.inf > 0 && transmissionSnapshot(s,c).netDaily > 0; });
  if (s.inf < 1 && environmentalLoad < 0.5 && !growingRemnant) s.fadeDays = (s.fadeDays || 0)+dt;
  else s.fadeDays = 0;
  if (s.fadeDays >= 30 && s.day >= 60) {
    s.cs.forEach(function(c){ c.recovered += c.inf; c.inf = 0; });
    s.recovered += s.inf; s.inf = 0;
    endGame(s,false,s.dead > s.recovered ? '宿主死亡过快，病原体尚未完成扩散便失去传播来源。' : '现有病例陆续恢复，未能建立持续传播。传播链已经消退。','传播链消退');
    return;
  }

  // ---------- 政府反制 ----------
  var closedNow = 0;
  for (var g = 0; g < s.cs.length; g++) {
    var y = s.cs[g];
    if (y.responseLevel < 3 || y.inf < 10000) continue;
    if (!y.airC && sev > 12 && Math.random() < 1-Math.exp(-0.012 * (1+y.hc) * (sev/20) * dt)) {
      y.airC = true; s.closedCount++;
      if (s.closedCount < 6) addNews(s, y.n + '宣布关闭全部国际机场。', !!s.mil.aircls);
      once(s, 'aircls', function(){ pushFlash(s, '路透社', y.n + '关闭全部国际机场', '该国已将机场封锁纳入本国应对措施。即使联合隔离解除，这项禁航仍会继续。'); });
    }
    if (!y.seaC && sev > 16 && Math.random() < 1-Math.exp(-0.010 * (1+y.hc) * (sev/20) * dt)) {
      y.seaC = true; s.closedCount++;
      if (s.closedCount < 10) addNews(s, y.n + '封锁港口，所有船只禁止靠岸。', !!s.mil.seacls);
      once(s, 'seacls', function(){ pushFlash(s, '美联社', y.n + '封锁全部港口', '该国海上出入通道已关闭。即使联合隔离解除，本国港口封锁仍会继续。'); });
    }
    if (!y.landC && sev > 25 && Math.random() < 1-Math.exp(-0.008 * (sev/30) * dt)) {
      y.landC = true; s.closedCount++;
    }
  }

  // ---------- 突变 ----------
  if (Math.random() < st.mut * dt) {
    var pool = [];
    for (var n = 0; n < NODES.length; n++) {
      var nd = NODES[n];
      if (!scenarioNode(s,nd) || nd.cat !== 'sym' || s.owned[nd.id] || !nodeUnlocked(s, nd)) continue;
      var ok = true;
      for (var r = 0; r < nd.req.length; r++) if (!s.owned[nd.req[r]]) ok = false;
      if (ok && (nd.req.length || Math.random() < 0.4)) pool.push(nd);
    }
    if (pool.length) {
      var pick = pool[Math.floor(Math.random() * pool.length)];
      s.purchasedEffects[pick.id] = evolutionEffectText(pick, s);
      s.owned[pick.id] = 1;
      s.lastSymptom = pick.id;
      s.mods.inf += pick.inf || 0; s.mods.sev += pick.sev || 0; s.mods.let += pick.let || 0;
      addNews(s, '病原体自发突变，获得症状「' + pick.n + '」。' + s.purchasedEffects[pick.id] + '。');
    }
  }

  // ---------- 重大新闻 ----------
  var deadShare = worldDeadFrac;
  if (shareInf >= 0.01) once(s, 'share1', function(){ pushFlash(s, '英国广播公司', '全球累计感染达到 1%', '每一百人中，已有一人感染过。'); });
  if (shareInf >= 0.10) once(s, 'share10', function(){ pushFlash(s, '路透社', '全球累计感染达到 10%', '已有 ' + s.ctryCount + ' 个国家和地区出现病例。'); });
  if (shareInf >= 0.35) once(s, 'share35', function(){ pushFlash(s, '新华社', '全球累计感染达到 35%', '多地医疗团队持续报告本地病例，各国将汇总数据交给联合应对团队。'); });
  if (shareInf >= 0.60) once(s, 'share60', function(){ pushFlash(s, '美国有线电视新闻网', '全球累计感染达到 60%', '每十人中，已有六人感染过。'); });
  if (shareInf >= 0.90) once(s, 'share90', function(){ pushFlash(s, '英国广播公司', '全球累计感染达到 90%', '每十人中，只剩一人从未感染。'); });

  if (s.dead >= 1e6) once(s, 'd1', function(){ pushFlash(s, '世界卫生组织', '死亡人数突破百万', '各国开始大规模掩埋尸体，世卫组织将本事件定性为「史无前例的灾难」。'); });
  if (s.dead >= 1e8) once(s, 'd2', function(){ pushFlash(s, '半岛电视台', '死亡人数突破一亿', '医院停尸间已无处安放，多国宣布暂停一切公共活动与选举。'); });
  if (deadShare >= 0.20) once(s, 'd3', function(){ pushFlash(s, '美联社', '五分之一人类死亡', '社会秩序彻底瓦解，货币与法律失去意义，幸存者以部落形式群居。'); });

  if (s.cureOn) {
    if (s.cure >= 25) once(s, 'c25', function(){ pushFlash(s, '世界卫生组织', '解药研发完成 25%', '联合研究团队发布第一份进度报告，后续结果将随研发进度更新。'); });
    if (s.cure >= 50) once(s, 'c50', function(){ pushFlash(s, '路透社', '解药研发过半', '各地研究团队完成中期会商，并发布下一阶段安排。'); });
    if (s.cure >= 75) once(s, 'c75', function(){ pushFlash(s, '英国广播公司', '解药研发进入最后阶段', '解药研究只剩最后四分之一。'); });
  }

  if (shareInf >= 0.9995) once(s,'world-covered',function(){
    addNews(s,'所有国家和地区都已出现病例。');
  });
  if (s.cureOn && researchCapacity(s) < 0.4) once(s,'research-disrupted',function(){
    reportResponse(s,'国际研究联盟','研究团队人手短缺','大范围重症与死亡削弱了研发能力，但幸存团队仍在继续研究。');
  });
  if (s.strategy) {
    applyStrategyEffects(s, GameStrategy.advance(s.strategy, strategyContext(s)));
  }
}

function pickDest(s, src, mode) {
  // 目的国权重：人口 + 机场概率
  var total = 0, cand = [];
  for (var i = 0; i < s.cs.length; i++) {
    var c = s.cs[i];
    if (!routeOpen(s, src, c, mode)) continue;
    if (c.uniqueInfected >= c.pop * 0.90 || (c.inf >= 1000 && c.recentGrowth > 0)) continue;
    var w = Math.pow(c.pop, 0.4) * (mode === 'air' ? (0.4 + c.air) : (0.5 + c.sea)) * Math.max(0.10,remainingNaive(c)/c.pop);
    if (mode === 'sea' && Math.abs(c.y) > 70) w *= 0.3;
    total += w; cand.push([c, w]);
  }
  if (!total) return null;
  var r = Math.random() * total;
  for (var k = 0; k < cand.length; k++) { r -= cand[k][1]; if (r <= 0) return cand[k][0]; }
  return cand[cand.length - 1][0];
}

function endGame(s, win, reason, resultTitle) {
  if (s.over) return;
  s.resultKind = win ? 'win' : 'loss';
  s.over = true; s.win = win; s.reason = reason; s.speed = 0;
  s.resultTitle = resultTitle;
}

// 按当前感染量而非累计病例计算；康复和死亡不会继续抬高奖励频率。
function dnaBubbleRate(s) {
  if (!s.started || s.over || s.dnaBubbleReserve < 1) return 0;
  if (!s.firstHumanCase) return 0;
  if (!(s.inf > 0)) return 0;
  return Math.min(1/BAL.dnaBubbleMinDays,
    (1 + 0.45 * Math.log10(Math.max(1,s.inf))) / BAL.dnaBubbleStartDays);
}

function advanceBubbleSchedule(s, dt) {
  var due = {dna:0,bio:0};
  if (!s.started || s.over || !(dt > 0)) return due;
  var rates = {dna:dnaBubbleRate(s), bio:s.firstHumanCase && s.inf >= 1 ? 1/BAL.bioBubbleDays : 0};
  ['dna','bio'].forEach(function(type){
    if (!rates[type]) { s.bubbleProgress[type] = 0; return; }
    var progress = s.bubbleProgress[type] + dt * rates[type];
    due[type] = Math.floor(progress + 1e-10);
    s.bubbleProgress[type] = Math.max(0,progress - due[type]);
  });
  return due;
}

function bubbleEligible(s,c){return !!c && s.started && !s.over && c.inf>=1;}
function bubbleCandidates(s){return s.cs.filter(function(c){return bubbleEligible(s,c);});}

/* 点击气泡 */
function popBubble(s, b) {
  if (s.over || b.blocked) return false;
  if (b.t === 'dna') { if(!bubbleEligible(s,s.cs[b.ci]))return false;creditDna(s, b.v || 1); }
  else {
    if (!s.firstHumanCase && s.originType === 'animal') return false;
    var c = s.cs[b.ci];
    if (!c || c.inf < 1) return false;
    var response = COUNTRY_RESPONSES[c.responseLevel || 0];
    if (response.eventMultiplier === 0) {
      b.blocked = true;
      s.blockedEvents++;
      return false;
    }
    var eventSize = Math.min(c.pop * 0.004, Math.ceil(c.inf * 0.08));
    var eventLimit = Math.max(3, Math.floor(s.inf * 0.1));
    var available = remainingNaive(c) + (c.recovered || 0) * immunityBreakthrough(s);
    addEventCases(s, c, Math.min(available, eventLimit, Math.max(2, eventSize)) * response.eventMultiplier);
  }
  return true;
}
//</SIM>

/* ============================ 界面层 ============================ */
if (typeof document !== 'undefined') (function(){
  var canvas = document.getElementById('map'), wrap = document.getElementById('mapwrap');
  var ctx = canvas.getContext('2d');
  var S = newGame('bacteria');
  var audio = window.GameAudio;
  var guide = window.GameGuide;
  var challenge = window.GameChallenge;
  var strategyUI = window.GameStrategyUI ? window.GameStrategyUI.create() : null;

  function renderStrategy(){
    var feedback = document.getElementById('bubbleFeedback');
    var feedbackMode = S.over ? 'ended' : 'active';
    if (feedback.dataset.mode !== feedbackMode) {
      clearTimeout(spawnBubble.feedbackTimer);
      feedback.dataset.mode = feedbackMode;
      feedback.textContent = '';
    }
    showBubbleLegendOnce();
    if (S.storyRoutesChanged) {
      if (mapEffects) mapEffects.clear();
      S.routeEvents = []; lastAircraftFrame = null;
      S.storyRoutesChanged = false;
    }
    if (!strategyUI) return;
    strategyUI.render(S.started && S.strategy ? GameStrategy.view(S.strategy, strategyContext(S))
      : null);
  }
  // 开局规则是本局轮换分配的点数与额外任务。
  var START_RULES = [
    { name:'即用补给', points:2 },
    { name:'收集委托', points:-1, goldTarget:3, goldReward:5 },
    { name:'首项折扣', points:0, discount:2 },
    { name:'基础起步', points:0 }
  ];
  var startRuleOffset = 0;
  var openingPressure = document.getElementById('openingPressure');
  var openingPressureTitle = document.getElementById('openingPressureTitle');
  var openingPressureHint = document.getElementById('openingPressureHint');
  var systemProgress = document.getElementById('systemProgress');
  var systemLevel = document.getElementById('systemLevel');
  var systemProgressText = document.getElementById('systemProgressText');
  var systemEvolutionProgress = document.getElementById('systemEvolutionProgress');
  var systemUpgrade = document.getElementById('systemUpgrade');
  var motherUpgradeHint = document.getElementById('motherUpgradeHint');
  var motherUpgradeLearnedKey = 'plague-inc-mother-upgrade-learned', motherUpgradeLearned = false;
  try { motherUpgradeLearned = localStorage.getItem(motherUpgradeLearnedKey) === '1'; } catch (e) {}
  try { motherUpgradeLearned = motherUpgradeLearned || sessionStorage.getItem(motherUpgradeLearnedKey) === '1'; } catch (e) {}
  var motherMeter = document.getElementById('motherHealth');
  var motherHealthValue = document.getElementById('motherHealthValue');
  var motherHealthSource = document.getElementById('motherHealthSource');
  var motherHealthFill = document.getElementById('motherHealthFill');
  var soundToggle = document.getElementById('soundToggle');
  var soundPreference = 'plague-inc-sound-muted';
  if (audio && soundToggle && (window.AudioContext || window.webkitAudioContext)) {
    try { audio.setMuted(localStorage.getItem(soundPreference) === 'true'); } catch (e) {}
    audio.setMusic(true);
    updateSoundToggle();
    soundToggle.hidden = false;

    var lastAudioTouchAt = -Infinity;
    function unlockSoundFromInteraction(event){
      if (!event.isTrusted || event.repeat || audio.isMuted() || soundToggle.contains(event.target)) return;
      if (event.type === 'touchend') lastAudioTouchAt = performance.now();
      if (event.type === 'click' && performance.now() - lastAudioTouchAt < 500) return;
      audio.unlock().then(updateSoundToggle);
      updateSoundToggle();
    }
    ['touchend','keydown','click'].forEach(function(type){
      document.getElementById('app').addEventListener(type, unlockSoundFromInteraction, {capture:true,passive:true});
    });
    soundToggle.addEventListener('click', function(){
      if (!audio.isMuted() && audio.needsRecovery && audio.needsRecovery()) {
        audio.unlock().then(updateSoundToggle);
        updateSoundToggle();
        return;
      }
      var muted = !audio.isMuted();
      audio.setMuted(muted);
      if (!muted) audio.unlock().then(updateSoundToggle);
      try { localStorage.setItem(soundPreference, String(muted)); } catch (e) {}
      updateSoundToggle();
    });
  }

  function updateSoundToggle(){
    var enabled = !audio.isMuted();
    var recovering = enabled && audio.needsRecovery && audio.needsRecovery();
    soundToggle.setAttribute('aria-pressed', String(enabled));
    soundToggle.classList.toggle('sound-recovering', Boolean(recovering));
    var label = recovering ? '声音尚未恢复，点击重试' : enabled ? '声音已开启，点击静音' : '声音已关闭，点击开启';
    soundToggle.setAttribute('aria-label', label);
    soundToggle.title = label;
  }

  var statTooltip = document.getElementById('statTooltip');
  var statTriggers = document.querySelectorAll('.stat-trigger,.dna-help');
  var activeStat = null, statPinned = false, statHideTimer = null;
  function hideStatTooltip(){
    clearTimeout(statHideTimer);
    if (activeStat) {
      activeStat.setAttribute('aria-expanded', 'false');
      activeStat.removeAttribute('aria-describedby');
    }
    activeStat = null; statPinned = false;
    statTooltip.hidden = true;
  }
  function showStatTooltip(button, pinned){
    var keepPinned = activeStat === button && statPinned;
    hideStatTooltip();
    activeStat = button; statPinned = pinned || keepPinned;
    document.getElementById('statTooltipTitle').textContent = button.querySelector('.sr-only').textContent;
    document.getElementById('statTooltipText').textContent = button.dataset.description;
    statTooltip.hidden = false;
    var rect = button.getBoundingClientRect(), tip = statTooltip.getBoundingClientRect();
    var appRect = document.getElementById('app').getBoundingClientRect();
    var leftEdge = Math.max(8, appRect.left + 8), rightEdge = Math.min(innerWidth - 8, appRect.right - 8);
    statTooltip.style.left = Math.max(leftEdge, Math.min(rect.left, rightEdge - tip.width)) + 'px';
    var anchorBottom = button.classList.contains('dna-help') ? document.querySelector('.bars').getBoundingClientRect().bottom : rect.bottom;
    statTooltip.style.top = Math.max(8, Math.min(anchorBottom + 10, innerHeight - tip.height - 8)) + 'px';
    button.setAttribute('aria-expanded', 'true');
    button.setAttribute('aria-describedby', 'statTooltip');
  }
  function scheduleStatTooltipHide(){
    clearTimeout(statHideTimer);
    if (!statPinned) statHideTimer = setTimeout(function(){
      if (!activeStat || !activeStat.matches(':focus-visible')) hideStatTooltip();
    }, 140);
  }
  statTriggers.forEach(function(button){
    button.addEventListener('pointerenter', function(event){
      if (event.pointerType === 'mouse') showStatTooltip(button, false);
    });
    button.addEventListener('pointerleave', scheduleStatTooltipHide);
    button.addEventListener('focus', function(){ showStatTooltip(button, false); });
    button.addEventListener('click', function(){
      if (activeStat === button && statPinned) hideStatTooltip();
      else showStatTooltip(button, true);
    });
  });
  statTooltip.addEventListener('pointerenter', function(){ clearTimeout(statHideTimer); });
  statTooltip.addEventListener('pointerleave', scheduleStatTooltipHide);
  function dismissOutsideStat(event){
    if (!event.target.closest('.stat-trigger,.dna-help') && !statTooltip.contains(event.target)) hideStatTooltip();
  }
  document.addEventListener('pointerdown', dismissOutsideStat);
  document.addEventListener('focusin', dismissOutsideStat);
  document.addEventListener('keydown', function(event){ if (event.key === 'Escape') hideStatTooltip(); });
  window.addEventListener('resize', hideStatTooltip);
  document.addEventListener('scroll', hideStatTooltip, true);

  function startRuleFor(idx){
    return S.diff === 'normal' ? START_RULES[(idx + startRuleOffset) % START_RULES.length] : null;
  }

  function startRuleHint(rule){
    if (rule.goldTarget) return '开局少 ' + Math.abs(rule.points) + ' 点，收满 ' + rule.goldTarget + ' 个金泡奖 ' + rule.goldReward + ' 点';
    if (rule.discount) return '首次进化最多省 ' + rule.discount + ' 点';
    return rule.points ? '开局额外获得 ' + rule.points + ' 点' : '按当前难度的初始 DNA 开局';
  }

  function collectForStartRule(){
    var rule = S.startRule;
    if (!rule || !rule.goldTarget || S.startGold >= rule.goldTarget) return;
    S.startGold++;
    if (S.startGold === rule.goldTarget) {
      creditDna(S, rule.goldReward);
      addNews(S, '收集委托完成，额外获得 ' + rule.goldReward + ' 点基因点数。');
    }
  }

  function renderOpeningPressure(){
    if (!openingPressure) return;
    var observing = S.started && S.originType === 'animal' && !S.firstHumanCase;
    openingPressure.hidden = !observing || S.over;
    if (openingPressure.hidden) return;
    openingPressureTitle.textContent = '动物宿主';
    openingPressureHint.textContent = '尚未传入人群 · 可进化动物接触或虫媒传播';
    openingPressure.classList.remove('is-secured','is-urgent');
  }

  function renderSystemProgress(){
    if (!systemProgress) return;
    systemProgress.hidden = S.over;
    if (systemProgress.hidden) return;
    var next = nextSystemTier(S);
    var earned = Math.floor(S.dnaEarned);
    var pointsShown = next ? Math.min(earned, next.points) : earned;
    var fill = next ? pointsShown / next.points * 100 : 100;
    systemLevel.textContent = S.systemLevel;
    systemProgressText.textContent = next ? pointsShown + '/' + next.points : '已满级';
    systemUpgrade.style.setProperty('--system-fill', fill + '%');
    var ready = canUpgradeSystem(S);
    systemUpgrade.disabled = !ready;
    var showUpgradeHint = ready && !motherUpgradeLearned && S.started && !helpOpen()
      && !(mobilePanelQuery && mobilePanelQuery.matches && mobilePanelOpen);
    motherUpgradeHint.hidden = !showUpgradeHint;
    systemUpgrade.classList.toggle('has-tap-hint', showUpgradeHint);
    if (showUpgradeHint) systemUpgrade.setAttribute('aria-describedby', 'motherUpgradeHint');
    else systemUpgrade.removeAttribute('aria-describedby');
    if (systemEvolutionProgress) {
      systemEvolutionProgress.hidden = !next || ready;
      if (next) systemEvolutionProgress.textContent = Math.min(S.purchasedEvolutions, next.evolutions) + '/' + next.evolutions + '项';
    }
    var description = '已满级';
    if (next) {
      var missing = [];
      if (earned < next.points) missing.push('累计再获得 ' + (next.points-earned) + ' 点 DNA');
      if (S.purchasedEvolutions < next.evolutions) missing.push('再买 ' + (next.evolutions-S.purchasedEvolutions) + ' 项进化');
      description = missing.length ? '升级还需：' + missing.join('，') : '点击升到 ' + (S.systemLevel+1) + ' 级';
    }
    systemUpgrade.title = description;
    systemUpgrade.setAttribute('aria-label', '瘟疫母体 ' + S.systemLevel + ' 级，' + description);
  }

  function renderMotherHealth(){
    if (!motherMeter) return;
    motherMeter.hidden = !S.started;
    if (motherMeter.hidden) return;
    var status = motherStatus(S);
    var health = Math.ceil(status.health);
    var critical = health <= 25;
    if (motherMeter.classList.contains('is-critical') !== critical) lastAircraftFrame = null;
    motherMeter.setAttribute('aria-valuenow', health);
    motherMeter.setAttribute('aria-valuetext', health + '% · ' + status.source);
    motherMeter.title = '母体生命 ' + health + '% · ' + status.source;
    motherMeter.classList.toggle('is-critical', critical);
    motherHealthValue.textContent = health + '%';
    if (motherHealthSource) {
      var labels = {'观察期':'观察', '解药进度':'解药'};
      var label = labels[status.source];
      motherHealthSource.hidden = !label;
      motherHealthSource.textContent = label || '';
    }
    if (motherHealthFill) motherHealthFill.style.width = health + '%';
  }

  if (systemUpgrade) systemUpgrade.addEventListener('click', function(){
    if (!upgradeSystem(S)) return;
    motherUpgradeLearned = true;
    try { localStorage.setItem(motherUpgradeLearnedKey, '1'); } catch (e) {}
    try { sessionStorage.setItem(motherUpgradeLearnedKey, '1'); } catch (e) {}
    if (audio) audio.play('evolve');
    updateHud(); renderNodes();
  });

  function helpOpen(){
    return !!(guide && guide.isHelpOpen && guide.isHelpOpen());
  }

  function gameClockPaused(){
    return S.speed <= 0 || helpOpen() || document.hidden || (mobilePanelQuery && mobilePanelQuery.matches && mobilePanelOpen);
  }

  var W = 0, H = 0, DPR = 1, paths = [];
  var mapX = 0, mapY = 0, mapWidth = 0, mapHeight = 0;
  var LAT0 = -56, LAT1 = 82;
  var M0 = merc(LAT1), M1 = merc(LAT0);

  var aircraftCanvas = document.createElement('canvas');
  aircraftCanvas.id = 'mapAircraft';
  aircraftCanvas.setAttribute('aria-hidden', 'true');
  aircraftCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
  canvas.insertAdjacentElement('afterend', aircraftCanvas);
  var aircraftCtx = aircraftCanvas.getContext('2d');
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var aircraftTime = 0, lastAircraftFrame = null;
  var mapEffects = window.GameMapEffects && window.GameMapEffects.create();
  var mapEffectsTime = 0, effectsVisible = false;
  var aircraftShape = new Path2D('M10 0Q10-1.6 7-1.6H2L-4-8H-6L-2.8-1.6H-7L-9-4H-11L-9.5 0L-11 4H-9L-7 1.6H-2.8L-6 8H-4L2 1.6H7Q10 1.6 10 0Z');

  function openAircraftPaths(){
    var ports = S.cs.filter(function(c){ return c.air > 0 && !transportClosed(c, 'air'); });
    var tracks = [], offset = Math.floor(S.day / 20);
    for (var i = 0; i < Math.min(3, ports.length); i++) {
      var from = ports[(offset + i * 19) % ports.length];
      for (var j = 1; j < ports.length; j++) {
        var to = ports[(offset + i * 19 + j + Math.floor(ports.length / 3)) % ports.length];
        if (Math.abs(from.x - to.x) > 170 || !routeOpen(S, from, to, 'air')) continue;
        tracks.push({from:from.i, to:to.i, offset:1.8 + i * 7.3});
        break;
      }
    }
    return tracks;
  }

  function addMapEffect(kind, fromId, toId, pathway){
    if (!mapEffects || !S.started || S.over) return;
    var mode = kind === 'water' ? 'sea' : kind;
    var source = S.cs[fromId], destination = S.cs[toId];
    if (!source || !destination) return;
    if (!routeOpen(S, source, destination, mode)) return;
    mapEffects.add(kind, source.i, destination.i, mapEffectsTime, pathway);
    lastAircraftFrame = null;
  }

  function projectMapEffect(index){
    var country = S.cs[index];
    return country ? project(country.x, country.y) : null;
  }

  function merc(lat){ return Math.log(Math.tan(Math.PI/4 + lat * Math.PI / 360)); }

  function resize(){
    var w = wrap.clientWidth, h = wrap.clientHeight;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    if (!w || !h || (w === W && h === H && dpr === DPR)) return;
    W = w; H = h;
    DPR = dpr;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    mapWidth = Math.min(w, h * 1.9);
    mapHeight = Math.min(h, w / 1.28);
    mapX = (w - mapWidth) / 2;
    mapY = (h - mapHeight) / 2;
    if (aircraftCtx) {
      aircraftCanvas.width = canvas.width;
      aircraftCanvas.height = canvas.height;
      aircraftCtx.setTransform(canvas.width / W,0,0,canvas.height / H,0,0);
      lastAircraftFrame = null;
    }
    buildPaths();
    S.bubbles.forEach(positionBubble);
    render();
  }

  function project(lon, lat){
    lat = Math.max(LAT0, Math.min(LAT1, lat));
    var x = mapX + (lon + 180) / 360 * mapWidth;
    var y = mapY + (M0 - merc(lat)) / (M0 - M1) * mapHeight;
    return [x, y];
  }

  function buildPaths(){
    paths = MAPDATA.countries.map(function(c){
      var p = new Path2D();
      for (var i = 0; i < c.r.length; i++){
        var ring = c.r[i], prevLon = null, brk = false;
        for (var j = 0; j < ring.length; j++){
          var lon = ring[j][0], lat = ring[j][1];
          var pt = project(lon, lat);
          if (j === 0) { p.moveTo(pt[0], pt[1]); brk = false; }
          else if (prevLon !== null && Math.abs(lon - prevLon) > 180) { p.closePath(); p.moveTo(pt[0], pt[1]); brk = true; }
          else { p.lineTo(pt[0], pt[1]); }
          prevLon = lon;
        }
        p.closePath();
      }
      return p;
    });
  }

  function lerp(a, b, t){ return [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, a[2]+(b[2]-a[2])*t]; }
  function rgb(c){ return 'rgb('+Math.round(c[0])+','+Math.round(c[1])+','+Math.round(c[2])+')'; }
  var C0 = [62,60,55], C1 = [126,22,14], C2 = [214,46,26], CD = [24,14,12];

  function countryColor(c){
    if (c.inf <= 0) return rgb(C0);
    var raw = Math.min(1, (c.inf + c.dead) / c.pop);
    var t = Math.pow(raw, 0.42);
    var dd = Math.min(1, c.dead / c.pop);
    var col = t < 0.45 ? lerp(C0, C1, t/0.45) : lerp(C1, C2, (t-0.45)/0.55);
    if (dd > 0.15) col = lerp(col, CD, Math.min(0.9, (dd - 0.15) * 1.2));
    return rgb(col);
  }

  var hover = -1, picked = -1, showInfo = -1;
  function render(){
    document.getElementById('countryPickHint').hidden = S.phase !== 'pick' || S.started || pendingStart >= 0;
    if (!W) return;
    ctx.setTransform(canvas.width / W,0,0,canvas.height / H,0,0);
    var og = ctx.createLinearGradient(0,0,0,H);
    og.addColorStop(0,'#0b1a20'); og.addColorStop(.55,'#070f13'); og.addColorStop(1,'#04080a');
    ctx.fillStyle = og; ctx.fillRect(0,0,W,H);
    // 经纬网格
    ctx.strokeStyle = 'rgba(120,150,140,.07)'; ctx.lineWidth = 1;
    for (var gx = -150; gx <= 150; gx += 30){ var p1 = project(gx, LAT1), p2 = project(gx, LAT0); ctx.beginPath(); ctx.moveTo(p1[0],p1[1]); ctx.lineTo(p2[0],p2[1]); ctx.stroke(); }
    for (var gy = -40; gy <= 80; gy += 20){ var q1 = project(-180, gy), q2 = project(180, gy); ctx.beginPath(); ctx.moveTo(q1[0],q1[1]); ctx.lineTo(q2[0],q2[1]); ctx.stroke(); }

    for (var i = 0; i < paths.length; i++){
      var c = S.cs[i];
      ctx.fillStyle = countryColor(c);
      ctx.fill(paths[i]);
      ctx.strokeStyle = c.storyClosure ? '#9ce5ff' : c.responseLevel === 3 ? 'rgba(127,189,255,.80)'
        : c.responseLevel === 2 ? 'rgba(247,198,115,.60)'
        : c.inf > 0 ? 'rgba(255,120,90,.35)' : 'rgba(150,160,150,.22)';
      ctx.lineWidth = c.storyClosure ? 1.8 : c.responseLevel >= 2 ? 1.1 : 0.7;
      ctx.setLineDash(c.storyClosure ? [4,3] : []);
      ctx.stroke(paths[i]);
    }
    ctx.setLineDash([]);
    canvas.dataset.isolatedCountries = S.cs.filter(function(c){ return c.storyClosure; }).map(function(c){ return c.i; }).join(',');
    // 选中高亮
    var hi = picked >= 0 ? picked : hover;
    if (hi >= 0 && paths[hi]){
      ctx.strokeStyle = '#8affc0'; ctx.lineWidth = 1.8; ctx.stroke(paths[hi]);
    }
  }

  function aircraftPoint(track, t){
    var rest = 1 - t;
    var start = rest * rest, middle = 2 * rest * t, end = t * t;
    var src = S.cs[track.from], dst = S.cs[track.to];
    var from = project(src.x, src.y), to = project(dst.x, dst.y);
    var bend = [(from[0] + to[0]) / 2, Math.max(mapY + 6, Math.min(from[1], to[1]) - Math.min(60, Math.abs(from[0] - to[0]) * .16))];
    return [
      start * from[0] + middle * bend[0] + end * to[0],
      start * from[1] + middle * bend[1] + end * to[1]
    ];
  }

  function drawAircraft(track){
    if (!routeOpen(S, S.cs[track.from], S.cs[track.to], 'air')) return;
    var t = ((aircraftTime + track.offset) % 22) / 12;
    if (t >= 1) return;
    var tip = aircraftPoint(track, t);
    var tail = aircraftPoint(track, Math.max(0, t - .065));
    var angle = Math.atan2(tip[1] - tail[1], tip[0] - tail[0]);
    aircraftCtx.save();
    aircraftCtx.globalAlpha = Math.min(1, 10 * t, 8 * (1 - t));
    aircraftCtx.beginPath();
    aircraftCtx.moveTo(tail[0], tail[1]);
    aircraftCtx.lineTo(tip[0], tip[1]);
    aircraftCtx.strokeStyle = 'rgba(154,218,230,.46)';
    aircraftCtx.lineWidth = 1;
    aircraftCtx.stroke();
    aircraftCtx.translate(tip[0], tip[1]);
    aircraftCtx.rotate(angle);
    aircraftCtx.fillStyle = '#c6eaf1';
    aircraftCtx.fill(aircraftShape);
    aircraftCtx.strokeStyle = '#102831';
    aircraftCtx.stroke(aircraftShape);
    aircraftCtx.restore();
  }

  function drawMother(health){
    var country = S.cs[S.motherCountry];
    if (!country) return;
    var point = project(country.x, country.y);
    var x = Math.max(11, Math.min(W - 11, point[0]));
    var y = Math.max(11, Math.min(H - 11, point[1]));
    var accent = health <= 25 ? '#ff9c86' : '#e3c1ff';
    aircraftCtx.save();
    aircraftCtx.beginPath();
    aircraftCtx.arc(x, y, 9, 0, Math.PI * 2);
    aircraftCtx.fillStyle = '#1d1126';
    aircraftCtx.fill();
    aircraftCtx.strokeStyle = accent;
    aircraftCtx.lineWidth = 1.5;
    aircraftCtx.stroke();
    aircraftCtx.beginPath();
    aircraftCtx.moveTo(x, y - 4);
    aircraftCtx.lineTo(x + 4, y);
    aircraftCtx.lineTo(x, y + 4);
    aircraftCtx.lineTo(x - 4, y);
    aircraftCtx.closePath();
    aircraftCtx.fillStyle = accent;
    aircraftCtx.fill();
    aircraftCtx.restore();
  }

  function updateAircraft(ts, elapsed){
    if (!aircraftCtx || !W) return;
    if (!S.started || S.over) {
      if (lastAircraftFrame !== null) {
        aircraftCtx.clearRect(0,0,W,H);
        lastAircraftFrame = null;
      }
      return;
    }
    var running = !gameClockPaused();
    var moving = running && !reducedMotion.matches;
    if (running) mapEffectsTime += elapsed * 1000;
    if (moving) aircraftTime = (aircraftTime + elapsed) % 22;
    if (lastAircraftFrame !== null && (!(moving || (running && effectsVisible)) || ts - lastAircraftFrame < 32)) return;
    aircraftCtx.clearRect(0,0,W,H);
    var aircraftPaths = openAircraftPaths();
    aircraftCanvas.dataset.routes = aircraftPaths.map(function(track){ return track.from + '>' + track.to; }).join(',');
    aircraftPaths.forEach(drawAircraft);
    var health = motherHealth(S);
    effectsVisible = !!mapEffects && mapEffects.draw(aircraftCtx, projectMapEffect, mapEffectsTime, W, H,
      reducedMotion.matches, health / 100);
    drawMother(health);
    lastAircraftFrame = ts;
  }

  if (reducedMotion.addEventListener) {
    reducedMotion.addEventListener('change', function(){ lastAircraftFrame = null; });
  }

  function playSymptom(id, manual){
    if (!audio) return;
    if (audio.playSymptom) audio.playSymptom(id, manual);
    else audio.play(id === 'cou' ? 'cough' : 'evolve');
  }

  function evolutionPurchasedFeedback(id){
    var node = NODES.find(function(n){ return n.id === id; });
    if (!node) return;
    playEvolutionScene(node);
    lastAircraftFrame = null;
    if (guide && S.started) guide.setStage('done');
    if (challenge && S.started) challenge.purchase(node.cat, S.day, Math.floor(S.dna));
  }

  function playEvolutionScene(node){
    var pose = EvolutionScenes.forNode(node);
    if (node.scenario==='demon' && audio) audio.playEvolution(pose);
    else if (node.cat === 'sym') playSymptom(node.id, true);
    else if (audio && audio.playEvolution) audio.playEvolution(node.pathway || pose || 'ability');
    else if (audio) audio.play('evolve');
    showEvolutionMapEffect(node, pose);
  }
  function showEvolutionMapEffect(node, pose){
    var layer=document.getElementById('evolutionEffects');
    if(!pose||!layer||!W||!S.started)return;
    var infected=S.cs.filter(function(country){return country.inf>0;});
    var choices=infected.length?infected:(S.motherCountry>=0?[S.cs[S.motherCountry]]:[]);
    if(!choices.length)return;
    var index=Math.max(0,(S.evolutionPurchases||[]).length-1)%choices.length;
    var country=choices[index],point=project(country.x,country.y);
    var effect=document.createElement('div');effect.className='map-evolution-fx acted fx-'+pose;
    effect.style.left=Math.min(layer.clientWidth-45,Math.max(45,point[0]))+'px';
    effect.style.top=Math.min(layer.clientHeight-15,Math.max(78,point[1]))+'px';
    var aura=document.createElement('span');aura.className='map-evolution-aura';
    var figure=document.createElement('span');figure.className='map-evolution-figure';
    figure.innerHTML=EvolutionScenes.art(pose);
    effect.append(aura,figure);layer.replaceChildren(effect);
    if (mobilePanelOpen && mobilePanelQuery.matches) {
      var copy = effect.cloneNode(true);
      document.getElementById('mobileScene').replaceChildren(copy);
      window.setTimeout(function(){copy.remove();},2400);
    }
    window.setTimeout(function(){effect.remove();},2400);
  }
  function animatePurchasedNode(id){
    var node = grid.querySelector('.node[data-id="' + id + '"]');
    if (!node) return;
    node.classList.remove('evolution-purchased');
    void node.offsetWidth;
    node.classList.add('evolution-purchased');
    node.addEventListener('animationend', function(){ node.classList.remove('evolution-purchased'); }, {once:true});
  }

  /* ------- 气泡 ------- */
  var bubbleLegend = '金色◆ 收集 DNA　红色☣ 增加感染';
  var bubbleLegendKey = 'plague-inc-bubble-legend-seen', bubbleLegendSeen = false, bubbleLegendTimer;
  try { bubbleLegendSeen = localStorage.getItem(bubbleLegendKey) === '1' || localStorage.getItem('plague-inc-guide-seen') === '1'; } catch (e) {}
  try { bubbleLegendSeen = bubbleLegendSeen || sessionStorage.getItem(bubbleLegendKey) === '1'; } catch (e) {}
  function rememberBubbleLegend(){
    bubbleLegendSeen = true;
    try { localStorage.setItem(bubbleLegendKey, '1'); } catch (e) {}
    try { sessionStorage.setItem(bubbleLegendKey, '1'); } catch (e) {}
  }
  function dismissBubbleLegend(){
    clearTimeout(bubbleLegendTimer);
    var feedback = document.getElementById('bubbleFeedback');
    if (feedback.textContent === bubbleLegend) feedback.textContent = '';
  }
  function showBubbleLegendOnce(){
    if (bubbleLegendSeen || !S.started || S.over || gameClockPaused() || flashBusy || S.flash.length) return;
    var feedback = document.getElementById('bubbleFeedback');
    if (feedback.hidden || feedback.textContent || !S.bubbles.some(function(b){ return b.t === 'dna'; })) return;
    rememberBubbleLegend();
    feedback.textContent = bubbleLegend;
    bubbleLegendTimer = setTimeout(dismissBubbleLegend, 6000);
  }
  var bubblesEl = document.getElementById('bubbles');
  var bubbleRadius = 28;
  var bubbleClock = 0, lastT = 0;
  document.addEventListener('visibilitychange', function(){ lastT = 0; });

  function positionBubble(bubble){
    var country = S.cs[bubble.ci];
    var point = project(country.x, country.y);
    bubble.el.style.left = Math.max(bubbleRadius, Math.min(W - bubbleRadius, point[0] + bubble.dx)) + 'px';
    bubble.el.style.top = Math.max(bubbleRadius, Math.min(H - bubbleRadius, point[1] + bubble.dy)) + 'px';
  }

  function spawnBubble(t){
    var cands = bubbleCandidates(S);
    if (!cands.length) return;
    var c = cands[Math.floor(Math.pow(Math.random(), 1.6) * cands.length)];
    if (t === 'bio' && c.responseLevel === 3) {
      popBubble(S, {t:'bio', ci:c.i});
      return;
    }
    var bubbleValue = t === 'dna' ? reserveDnaBubble(S,Math.random() < 0.25 ? 2 : 1) : 0;
    if (t === 'dna' && !bubbleValue) return;
    var el = document.createElement('button');
    el.type = 'button';
    el.className = 'bub ' + (t === 'dna' ? 'd' : 'b');
    var b = {
      el: el, t: t, ci: c.i, dx: (Math.random() - 0.5) * 22, dy: (Math.random() - 0.5) * 16,
      v: bubbleValue, born: bubbleClock
    };
    if (t === 'dna') {
      var diamond = document.createElement('span');
      diamond.className = 'bubble-diamond';
      diamond.setAttribute('aria-hidden', 'true');
      var pointsLabel = document.createElement('span');
      pointsLabel.className = 'bubble-points';
      pointsLabel.textContent = b.v;
      el.appendChild(diamond);
      el.appendChild(pointsLabel);
      el.setAttribute('aria-label', c.n+' · 收集 ' + b.v + ' 点基因点数');
      el.title = c.n+' · DNA +' + b.v;
    } else {
      var eventLabel = document.createElement('span');
      eventLabel.className = 'bubble-event';
      eventLabel.setAttribute('aria-hidden', 'true');
      eventLabel.textContent = '☣';
      el.appendChild(eventLabel);
      var responseLabel = document.createElement('span');
      responseLabel.className = 'bubble-response';
      responseLabel.setAttribute('aria-hidden', 'true');
      el.appendChild(responseLabel);
      renderBubbleResponse(b);
    }
    positionBubble(b);
    el.addEventListener('click', function(ev){
      ev.stopPropagation();
      if (S.over || helpOpen()) return;
      var before = Math.round(S.cs[b.ci].inf);
      var applied = popBubble(S, b);
      el.remove(); S.bubbles.splice(S.bubbles.indexOf(b),1);
      dismissBubbleLegend();
      if (t === 'dna') {
        if (!bubbleLegendSeen) rememberBubbleLegend();
        collectForStartRule();
        pulseDna();
        if (guide) guide.setStage('upgrade');
        if (challenge) challenge.bubble(S.day, Math.floor(S.dna));
      }
      updateHud();
      if (t === 'dna') renderNodes();
      var feedback = document.getElementById('bubbleFeedback');
      if (feedback && t === 'bio') {
        clearTimeout(showCountry.t);
        cinfo.style.display = 'none'; showInfo = -1; feedback.hidden = false;
        var change = Math.max(0, Math.round(S.cs[b.ci].inf) - before);
        feedback.textContent = S.covid&&applied ? S.cs[b.ci].n+' · 发生了一次聚集接触' : !applied ? '当地防控阻止了这次传播'
          : S.cs[b.ci].n + (change ? ' · 当地感染 +' + fmt2(change) : ' · 暂无新增病例');
        clearTimeout(spawnBubble.feedbackTimer);
        spawnBubble.feedbackTimer = setTimeout(function(){ feedback.textContent = ''; }, 5000);
      }
      if (audio && applied) audio.play(t);
    });
    bubblesEl.appendChild(el);
    S.bubbles.push(b);
  }

  function renderBubbleResponse(b){
    if (b.t !== 'bio') return;
    var c = S.cs[b.ci];
    if (b.responseLevel === c.responseLevel) return;
    b.responseLevel = c.responseLevel;
    b.el.classList.toggle('responding', c.responseLevel > 0);
    var reduction = Math.round((1 - COUNTRY_RESPONSES[c.responseLevel].eventMultiplier) * 100);
    if (c.responseLevel === 3) {
      popBubble(S, b);
      b.blockedAt = bubbleClock;
      b.el.disabled = true;
      b.el.classList.add('blocked');
      b.el.querySelector('.bubble-event').textContent = '🛡';
    }
    b.el.querySelector('.bubble-response').textContent = b.blocked ? '已拦截' : reduction ? '−' + reduction + '%' : '';
    var description = c.n + ' · 传播事件，增加当地少量感染，不增加 DNA'
      + (c.responseLevel > 0 ? ' · ' + COUNTRY_RESPONSES[c.responseLevel].name + ' · '
      + (b.blocked ? '红色气泡事件已被拦截' : '红色气泡事件效果减少 ' + reduction + '%') : '');
    b.el.setAttribute('aria-label', description);
    b.el.title = description;
  }

  function pulseDna(){
    var box = document.querySelector('.dnabox');
    if (!box) return;
    box.style.transform = 'scale(1.12)';
    setTimeout(function(){ box.style.transform = ''; }, 120);
  }

  var lastRender = 0, forceRender = true;
  function loop(ts){
    if (!lastT) lastT = ts;
    var real = Math.min(0.25, (ts - lastT) / 1000);
    lastT = ts;
    var sp = S.speed;
    if (!gameClockPaused() && !S.over && S.phase === 'play' && S.started){
      bubbleClock += real * 1000;
      var previousSymptom = S.lastSymptom;
      var playedDays = real / BAL.daySec * sp;
      tickSim(S, playedDays);
      closeEvolutionObservations(S);
      if (!S.over) {
        S.routeEvents.splice(0).forEach(function(route){
          addMapEffect(route.mode === 'sea' ? 'water' : route.mode, route.from, route.to, route.pathway);
        });
        S.localTransmissionEvents.splice(0).forEach(function(event){
          if (mapEffects) mapEffects.pulse(event.pathway, event.country, mapEffectsTime);
        });
        if (S.lastSymptom !== previousSymptom) playSymptom(S.lastSymptom);
        for (var i = S.bubbles.length - 1; i >= 0; i--){
          var bubble = S.bubbles[i];
          renderBubbleResponse(bubble);
          if (!bubbleEligible(S,S.cs[bubble.ci]) || (bubble.blocked && bubbleClock - bubble.blockedAt > 600) || bubbleClock - bubble.born > 6500) {
            bubble.el.remove(); S.bubbles.splice(i,1);
          }
        }
        var dueBubbles = advanceBubbleSchedule(S, playedDays);
        ['dna','bio'].forEach(function(type){
          for (var count = 0; count < dueBubbles[type] && S.bubbles.length < 6; count++) spawnBubble(type);
        });
      }
    }
    if((S.covid||S.demon)&&ts-lastCovidSave>5000){saveCovid();lastCovidSave=ts;}
    if (S.over) checkEnd();
    if (ts - lastRender > 260 || forceRender) { render(); lastRender = ts; forceRender = false; }
    updateAircraft(ts, real);
    requestAnimationFrame(loop);
  }

  /* ------- HUD ------- */
  var dnEl = document.getElementById('dn'), dnumEl = document.getElementById('dnum'), ptypeEl = document.getElementById('ptype');
  var dnaEl = document.getElementById('dna'), vI = document.getElementById('vI'), vS = document.getElementById('vS'), vL = document.getElementById('vL');
  var pI = document.getElementById('pI'), pS = document.getElementById('pS'), pL = document.getElementById('pL');
  var wInf = document.getElementById('wInf'), wDead = document.getElementById('wDead'), wCtry = document.getElementById('wCtry');
  var wPop = document.getElementById('wPop'), cureBar = document.getElementById('cureBar'), curePct = document.getElementById('curePct');
  var grid = document.getElementById('grid');

  function fmt(n){
    if (n >= 1e9) return (n/1e9).toFixed(2) + ' 亿';
    if (n >= 1e8) return (n/1e8).toFixed(2) + ' 亿';
    if (n >= 1e4) return (n/1e4).toFixed(1) + ' 万';
    return Math.round(n).toString();
  }
  var fmt2 = function(n){
    if (n >= 1e8) return (n/1e8).toFixed(2)+'亿';
    if (n >= 1e4) return (n/1e4).toFixed(1)+'万';
    return Math.round(n);
  };

  var observationBox = document.getElementById('upgradeObservations');
  var observationList = document.getElementById('upgradeObservationList');
  var observationSignature = '';

  function renderEvolutionObservations(){
    if (!observationBox || !observationList) return;
    observationBox.hidden = !S.evolutionObservations.length;
    if (observationBox.hidden) return;
    document.getElementById('upgradeObservationsTitle').textContent=(S.covid||S.demon)?'进化后的实际变化':'进化观察 · 8 天';
    observationBox.querySelector('.observation-note').textContent=(S.covid||S.demon)?'持续跟踪至本局结束，不设统一观察天数。差值包含同期传播、防控、免疫和其他进化，不能单独归因于这一项；不是隔离期或住院时长。':'包含期间其他进化与事件影响。';
    var current = observationCounts(S);
    var entries = S.evolutionObservations.map(function(record){
      var end = record.end ?? S.day;
      var elapsed = Math.max(0,(S.covid||S.demon) ? Math.floor(end-record.start) : Math.min(EVOLUTION_OBSERVATION_DAYS,Math.floor(end - record.start)));
      return {name:record.name, effect:record.effect, day:Math.floor(record.purchasedAt ?? record.start), elapsed:elapsed, duration:Math.max(0,end-record.start), ended:!!record.after, waiting:!!record.awaitingFirstCase,
              before:record.before, after:record.after || current, pathway:record.pathway,
              pathwayAdded:record.pathwayAdded == null ? Math.max(0, ((S.pathwayTotals || {})[record.pathway] || 0) - (record.pathwayBefore || 0)) : record.pathwayAdded,
              dailyBefore:record.dailyBefore, dailyAfter:record.dailyAfter, speedBefore:record.speedBefore, speedAfter:record.speedAfter};
    });
    var signature = JSON.stringify(entries);
    if (signature === observationSignature) return;
    observationSignature = signature;
    var names = ['当前感染', S.covid?'在院人数':'重症需住院', '已死亡', '当前康复'];
    observationList.replaceChildren(...entries.map(function(entry){
      var card = document.createElement('article');
      card.className = 'upgrade-observation';
      var title = document.createElement('h3');
      title.textContent = entry.name;
      var time = document.createElement('p');
      time.className = 'observation-time';
      time.textContent = '第 ' + entry.day + ' 天进化 · ' + (entry.waiting ? '等待人类首例' : (S.covid||S.demon) ? '已过去 '+entry.elapsed+' 天'+(entry.ended?' · 本局结算':' · 持续记录') : entry.elapsed + '/' + EVOLUTION_OBSERVATION_DAYS + ' 天');
      card.append(title, time);
      if (entry.effect) {
        var effect = document.createElement('p');
        effect.className = 'observation-time';
        effect.textContent = entry.effect;
        card.append(effect);
      }
      if (entry.pathway) {
        var pathway = document.createElement('p');
        pathway.className = 'observation-pathway';
        pathway.textContent = (entry.speedAfter > entry.speedBefore ? '同条件新增速率 ' + rateText(entry.speedBefore) + '→' + rateText(entry.speedAfter) + '/天；' : '')
          + PATHWAYS[entry.pathway].name + '：观察期实际新增 ' + rateText(entry.pathwayAdded)
          + (entry.duration > 0 ? '，平均 ' + rateText(entry.pathwayAdded / entry.duration) + ' / 天' : '，等待病例变化')
          + '（含同期影响）';
        card.append(pathway);
      }
      names.forEach(function(name, index){
        var before = entry.before[index] || 0, after = entry.after[index] || 0, change = after - before;
        var row = document.createElement('div');
        row.className = 'observation-row';
        var label = document.createElement('span');
        label.textContent = name;
        var values = document.createElement('small');
        values.className = 'observation-values';
        values.textContent = fmt2(before) + ' → ' + fmt2(after);
        var delta = document.createElement('strong');
        delta.className = 'observation-delta';
        delta.textContent = (change > 0 ? '+' : (change < 0 ? '−' : '')) + fmt2(Math.abs(change));
        row.append(label, values, delta);
        card.append(row);
      });
      return card;
    }));
  }

  function cureReadout(){
    if (!S.cureOn) return '未启动';
    if (S.cure >= 100) return '完成';
    return (Math.floor(S.cure * 10) / 10).toFixed(1) + '%';
  }

  function cumulativeReadout(){
    var share = S.totalPop ? (S.uniqueInfected || 0) / S.totalPop : 0;
    var scale = share >= 0.99 ? 100 : 10;
    return (Math.floor(share * 100 * scale) / scale).toFixed(scale === 100 ? 2 : 1) + '%';
  }

  function rateText(value){
    return transmissionRateText(value);
  }

  function globalTransmissionReadout(){
    if(S.covid)return {daily:S.dailyNew,recovered:0,deaths:0,reinfections:0,net:0,components:{air:0,water:0,livestock:0,rodent:0,insect:0,blood:0}};
    var daily = 0, recovered = 0, deaths = 0, reinfections = 0, totals = {};
    Object.keys(PATHWAYS).forEach(function(id){ totals[id] = 0; });
    if (S.started && S.firstHumanCase && !S.over) S.cs.forEach(function(c){
      if (c.inf <= 0) return;
      var snapshot = transmissionSnapshot(S, c);
      daily += snapshot.dailyNew;
      recovered += snapshot.dailyRecovered || 0; deaths += snapshot.dailyDeaths || 0; reinfections += snapshot.dailyReinfection || 0;
      snapshot.components.forEach(function(part){ totals[part.id] += part.daily; });
    });
    return {daily:daily, recovered:recovered, deaths:deaths, reinfections:reinfections, net:daily-recovered-deaths, components:totals};
  }

  function countryPathwayHint(c){
    var profile = countryTransmissionProfile(c);
    var sorted = Object.keys(profile.fits).sort(function(a,b){ return profile.fits[b] - profile.fits[a]; });
    function grade(value){ return value >= 0.7 ? '较强' : value >= 0.45 ? '中等' : '有限'; }
    var response = profile.response == null ? profile.care : profile.response;
    var hygiene = profile.hygiene == null ? profile.care : profile.hygiene;
    return '本局医疗 ' + grade(profile.care) + ' · 发现' + (response >= 0.7 ? '较快' : response >= 0.45 ? '适中' : '较慢')
      + ' · 卫生防护 ' + grade(hygiene) + '；'
      + sorted.slice(0,2).map(function(id){ return PATHWAYS[id].name + ' ×' + profile.fits[id].toFixed(2); }).join(' · ')
      + '；空港 ' + c.air + ' / 海港 ' + c.sea + ' / 邻区 ' + c.nb.length;
  }

  function renderTransmissionData(){
    var readout = globalTransmissionReadout();
    var box = document.getElementById('transmissionReadout');
    box.hidden = !S.started;
    document.getElementById('dLocalGrowth').textContent = '约 ' + rateText(readout.daily) + ' / 天';
    document.getElementById('dRecoveryRate').textContent = rateText(readout.recovered) + ' / 天';
    document.getElementById('dReinfectionRate').textContent = rateText(readout.reinfections) + ' / 天';
    var list = document.getElementById('pathwayBreakdown');
    var signature = JSON.stringify([readout, S.pathwayTotals]);
    if (list.dataset.signature === signature) return;
    list.dataset.signature = signature;
    list.replaceChildren.apply(list, Object.keys(PATHWAYS).map(function(id){
      var meta = PATHWAYS[id], row = document.createElement('li');
      var label = document.createElement('span');
      label.textContent = meta.ic + ' ' + meta.name;
      var value = document.createElement('strong');
      value.textContent = rateText(readout.components[id]) + ' / 天';
      var detail = document.createElement('small');
      detail.textContent = '本局累计新增 ' + fmt2((S.pathwayTotals || {})[id] || 0);
      row.title = meta.description || '';
      row.style.setProperty('--pathway-color', meta.color || '#abc');
      row.append(label,value,detail); return row;
    }));
  }

  var pressureRun = null;
  function updateResearchTension(){
    var stage = S.started && !S.over && S.cureOn ? (S.cure >= 90 ? 2 : S.cure >= 75 ? 1 : 0) : 0;
    var paused = gameClockPaused();
    if (wrap.dataset.researchPressure !== String(stage)) wrap.dataset.researchPressure = String(stage);
    wrap.classList.toggle('pressure-paused', paused);
    if (cureBar.parentElement.dataset.pressure !== String(stage)) cureBar.parentElement.dataset.pressure = String(stage);
    if (pressureRun !== S) {
      pressureRun = S;
      S.researchCueStage = Math.max(S.researchCueStage || 0, stage);
    } else if (!paused && stage > (S.researchCueStage || 0)) {
      S.researchCueStage = stage;
      if (audio) audio.play(stage === 2 ? 'lastCall' : 'researchPulse');
    }
  }

  function updateHud(){
    var st = stats(S);
    dnEl.textContent = S.name;
    ptypeEl.textContent = S.named ? S.p.name : '待定性';
    dnumEl.textContent = Math.floor(S.day);
    var points = Math.floor(S.dna);
    dnaEl.textContent = points;
    if (challenge && S.started) challenge.update(S.day, points);
    vI.textContent = Math.round(st.inf); vS.textContent = Math.round(st.sev); vL.textContent = Math.round(st.let);
    pI.style.width = Math.min(100, st.inf/70*100) + '%';
    pS.style.width = Math.min(100, st.sev/50*100) + '%';
    pL.style.width = Math.min(100, st.let/50*100) + '%';
    wInf.textContent = fmt2(S.inf);
    var growthReadout = globalTransmissionReadout();
    document.getElementById('worldGrowth').textContent = '新增 ' + rateText(growthReadout.daily) + '/天';
    document.getElementById('wRecovered').textContent = fmt2(S.recovered || 0);
    wDead.textContent = fmt2(S.dead);
    wCtry.textContent = S.ctryCount + '/' + MAPDATA.countries.length;
    wPop.textContent = '世界 ' + (S.totalPop/1e8).toFixed(1) + ' 亿';
    var mi = document.getElementById('mapInf');
    if (mi) mi.textContent = cumulativeReadout();
    if (showInfo >= 0) renderCountry(showInfo);
    if (cat === 'data') fillData();
    cureBar.style.width = S.cure + '%';
    curePct.textContent = cureReadout();
    updateResearchTension();
    if (S.newsDirty) { renderNewsLog(); S.newsDirty = false; }
    renderSystemProgress();
    renderMotherHealth();
    renderOpeningPressure();
    renderResponsePressure();
    renderStrategy();
    if(S.covid){ptypeEl.textContent=CovidSim.dateOf(S.covid.day);document.getElementById('covidReturn').hidden=false;CovidGameUI.hud(S);}
    const wardLine=document.getElementById('demonWard');
    const wardText=S.demon?DemonGame.wardStatus(S):'';
    wardLine.hidden=!wardText;
    if(wardText){
      if(wardLine.textContent!==wardText)wardLine.textContent=wardText;
      wardLine.classList.toggle('ward-closing',S.demon.wards.due!==null);
    }
    if(S.demon){document.getElementById('covidReturn').hidden=false;DemonUI.hud(S);}
    if(typeof GameEvolution!=='undefined')GameEvolution.render(S);
  }

  function renderResponsePressure(){
    if(S.demon){document.getElementById('responsePressure').hidden=true;return;}
    if(S.covid){document.getElementById('responsePressure').hidden=true;return;}
    var panel = document.getElementById('responsePressure');
    panel.hidden = !S.started || !S.reportedCount || S.over;
    if (panel.hidden) return;
    var response = countryResponseSummary(S);
    var active = response.counts[2] + response.counts[3];
    document.getElementById('responsePressureValue').textContent = active
      ? '协同 ' + response.counts[2] + ' · 应急 ' + response.counts[3] + ' · 研发 +' + (response.bonus * 100).toFixed(1) + '%'
      : '公开通报 ' + response.counts[1] + ' 国 · 病例监测';
    panel.title = '各国应对贡献的额外研发加成 ' + (response.bonus * 100).toFixed(2)
      + '%' + (S.cureOn ? '，正在生效' : '，联合研发启动后生效')
      + '；本局已拦截 ' + S.blockedEvents + ' 次红色气泡事件。双击国家查看当地措施。';
  }

  /* ------- 进化面板 ------- */
  var cat = 'tra';
  var tabs = document.querySelectorAll('.tabs button');
  var mobilePanelQuery = window.matchMedia('(max-width:859px)');
  var mobilePanelOpen = false, panelBeforeHelp = false;
  var appElement = document.getElementById('app');
  var mobilePanelClose = document.getElementById('mobilePanelClose');
  function updateMobilePanelGeometry(){
    var top = Math.max(0,document.querySelector('.hdr').getBoundingClientRect().bottom-appElement.getBoundingClientRect().top) + 'px';
    if (appElement.style.getPropertyValue('--mobile-panel-top') !== top) appElement.style.setProperty('--mobile-panel-top',top);
  }
  function syncMobilePanel(){
    if (!mobilePanelQuery.matches) mobilePanelOpen = false;
    else if (helpOpen()) mobilePanelOpen = true;
    appElement.classList.toggle('mobile-panel-open',mobilePanelOpen);
    ['.bars','.world','.mapwrap','.news-row'].forEach(function(selector){
      document.querySelector(selector).inert = mobilePanelOpen;
    });
    var title = document.getElementById('mobilePanelTitle');
    if (title) title.textContent = {tra:'传播进化',sym:'症状进化',abi:'能力进化',data:'疫情数据'}[cat];
    tabs.forEach(function(tab){
      tab.setAttribute('aria-controls',tab.dataset.cat === 'data' ? 'dataview' : 'grid');
      if (mobilePanelQuery.matches) tab.setAttribute('aria-expanded',String(mobilePanelOpen && tab.dataset.cat === cat));
      else tab.removeAttribute('aria-expanded');
    });
    updateMobilePanelGeometry();
  }
  function setMobilePanel(open){
    if (!open && helpOpen()) {
      panelBeforeHelp = false;
      document.getElementById('guideClose').click();
    }
    mobilePanelOpen = mobilePanelQuery.matches && open;
    hideStatTooltip();
    syncMobilePanel();
  }
  if (mobilePanelClose) mobilePanelClose.addEventListener('click',function(){
    setMobilePanel(false);
    var activeTab = document.querySelector('.tabs button.on');
    if (activeTab) activeTab.focus({preventScroll:true});
  });
  document.addEventListener('keydown',function(event){
    if (event.key === 'Escape' && mobilePanelOpen && !helpOpen()) {
      setMobilePanel(false);
      var activeTab = document.querySelector('.tabs button.on');
      if (activeTab) activeTab.focus({preventScroll:true});
    }
  });
  document.addEventListener('game-help-toggle',function(event){
    if (event.detail.open) {
      panelBeforeHelp = mobilePanelOpen;
      setMobilePanel(true);
    } else {
      setMobilePanel(panelBeforeHelp);
      if (mobilePanelOpen && mobilePanelClose) requestAnimationFrame(function(){ mobilePanelClose.focus({preventScroll:true}); });
    }
  });
  mobilePanelQuery.addEventListener('change',syncMobilePanel);
  window.addEventListener('resize',updateMobilePanelGeometry);
  if (window.ResizeObserver) new ResizeObserver(updateMobilePanelGeometry).observe(document.querySelector('.hdr'));
  syncMobilePanel();
  for (var i = 0; i < tabs.length; i++){
    tabs[i].setAttribute('aria-pressed', String(tabs[i].dataset.cat === cat));
    tabs[i].addEventListener('click', function(event){
      if (event.isTrusted && mobilePanelQuery.matches && mobilePanelOpen && cat === this.dataset.cat) {
        setMobilePanel(false);
        return;
      }
      if (cat !== this.dataset.cat) grid.scrollTop = 0;
      cat = this.dataset.cat;
      for (var k = 0; k < tabs.length; k++) {
        var selected = tabs[k] === this;
        tabs[k].classList.toggle('on', selected);
        tabs[k].setAttribute('aria-pressed', String(selected));
      }
      setMobilePanel(true);
      renderNodes();
      var firstAvailable = this.classList.contains('has-available') && grid.querySelector('.node.can');
      if (firstAvailable) firstAvailable.scrollIntoView({block:'nearest'});
    });
  }

  var nodeSig = '', availabilitySig = '';
  function renderTabAvailability(){
    var counts = {tra:0, sym:0, abi:0};
    var names = {tra:'传播', sym:'症状', abi:'能力', data:'数据'};
    if (S.started && !S.over) NODES.forEach(function(node){ if (canBuy(S, node)) counts[node.cat]++; });
    tabs.forEach(function(tab){
      var category = tab.dataset.cat;
      var count = counts[category] || 0;
      tab.classList.toggle('has-available', count > 0);
      tab.dataset.available = count;
      tab.title = count ? count + ' 项可升级' : '';
      tab.setAttribute('aria-label', names[category] + (count ? '，' + count + ' 项可升级' : ''));
    });
  }

  function renderNodes(){
    var statusSig = S.pid + '|' + S.started + '|' + S.firstHumanCase + '|' + S.over + '|' + S.diff + '|' + Math.floor(S.dna) + '|' + Object.keys(S.owned).length + '|' + S.nextUpgradeDiscount + '|' + S.systemLevel;
    if(S.demon?.wards)statusSig+='|'+S.demon.wards.cleared;
    if (statusSig !== availabilitySig) {
      availabilitySig = statusSig;
      renderTabAvailability();
    }
    var dv = document.getElementById('dataview');
    if (cat === 'data'){ dv.style.display = 'flex'; grid.style.display = 'none'; fillData(); return; }
    dv.style.display = 'none'; grid.style.display = 'flex';
    var sig = cat + '|' + statusSig;
    if (sig === nodeSig) return;
    nodeSig = sig;
    var groups = new Map();
    for (var i = 0; i < NODES.length; i++){
      var n = NODES[i]; if (n.cat !== cat || !scenarioNode(S,n)) continue;
      var group = n.group || '其他进化';
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group).push(n);
    }
    var html = '';
    var groupNumber = 0;
    groups.forEach(function(nodes, title){
      var titleId = 'upgrade-group-' + cat + '-' + groupNumber++;
      html += '<section class="upgrade-group" aria-labelledby="'+titleId+'">'
           + '<h3 class="upgrade-group-title" id="'+titleId+'">'+title+'</h3>'
           + (cat === 'tra' ? '<p class="upgrade-group-note">' + ({'空气传播':'聚居更快，易受防护抑制','水源传播':'环境积累，消退较慢','动物接触':'牲畜依赖乡野，鼠类依赖聚居','虫媒传播':'随地区与季节变化','血液传播':'接触范围有限，防护影响大'}[title] || '') + '</p>' : '')
           + (S.demon?.wards && ['痛苦路线','憎恨路线'].includes(title) ? '<p class="upgrade-group-note">穿刺、窒息、刃臂、优先攻击驱魔者四选一。立誓会引来三道圣印，先比较每种誓约的 DNA 开销。全球死亡达 45%、72%、93% 时，圣印依次开启并自动扣除 DNA。点数不足时有八天补足。学会「'+(title==='痛苦路线'?'自毁倾向':'爆裂怒火')+'」可让末印少耗 22 DNA。</p>' : '')
           + '<div class="upgrade-group-cards">';
      nodes.forEach(function(n){
        var owned = ownedNode(S, n.id);
        var replaySound = owned && (n.cat === 'sym' || EvolutionScenes.forNode(n)) && !S.over;
        var cost = nodeCost(S, n);
        var lock = owned ? '' : nodeLockReason(S, n, cost);
        var unlocked = nodeUnlocked(S, n);
        var available = canBuy(S, n);
        var cls = owned ? 'own' : (!unlocked ? 'lock tier-lock' : (available ? 'can' : 'unlocked'));
        var state = owned ? '已升级' : (!unlocked ? '待解锁' : (available ? '可升级' : '已解锁'));
        var icon = owned ? '✓' : (!unlocked ? '🔒' : (available ? '↑' : ''));
        var reason = '';
        var explanation = '';
        if(lock==='sealed'){
          state='誓约已封'; reason=state; explanation='本局已选择「'+DemonGame.byName(S.demon.wards.pact).n+'」';
        } else if(lock==='route-root'){
          reason='需前置'; explanation='先学会「'+(n.group==='痛苦路线'?'痛苦':'憎恨')+'」';
        } else if(lock==='choose'){
          reason='需立誓'; explanation=n.originalName==='Suicidal'?'先选穿刺或窒息':'先选刃臂或优先攻击驱魔者';
        } else if (lock === 'tier') {
          var level = nodeSystemLevel(n);
          reason = '需母体' + level + '级';
          explanation = '需要瘟疫母体 ' + level + ' 级';
        } else if (lock === 'start') {
          reason = '待开局';
          explanation = '先选起始地区';
        } else if (lock === 'human-case') {
          reason = '等待首例';
          explanation = '等到首例人类病例出现';
        } else if (lock === 'prerequisite') {
          reason = '需前置';
          var pending = n.req.filter(function(id){ return !ownedNode(S, id); });

          var names = pending.map(function(id){
            var required = NODES.find(function(node){ return node.id === id; });
            return required ? required.n : id;
          });
          var requirements = names.map(name=>'「'+name+'」');
          if(n.reqAny?.length&&!n.reqAny.some(id=>ownedNode(S,id))){
            var alternatives=n.reqAny.map(id=>NODES.find(node=>node.id===id).n);
            requirements.push('「'+alternatives.join('」或「')+'」中的一项');
          }
          explanation = '先解锁' + requirements.join('、');
        } else if (lock === 'points') {
          var missing = cost - Math.floor(S.dna);
          reason = '缺' + missing + '点';
          explanation = '还差 ' + missing + ' 点基因点数';
        }
        if (S.over && !owned && unlocked) { reason = '本局结束'; explanation = '本局已结束，无法继续升级'; }
        if (replaySound) explanation = '重播' + n.n + '动作和音效';
        var effect = lock || replaySound ? '' : evolutionEffectText(n, S);
        var pactText = S.demon ? DemonGame.pactNote(S,n) : '';
        var label = n.n + '，' + state + (pactText ? '，'+pactText : '') + (effect ? '，' + effect : '') + (explanation ? '，' + explanation : '') + (owned ? '' : '，需要 ' + cost + ' 点');
        html += '<div class="node-wrap"><button type="button" class="node '+cls+'" data-id="'+n.id+'" data-unlocked="'+unlocked+'"'
             + ' aria-label="'+label+'" aria-disabled="'+!(available || replaySound)+'"'
             + ((explanation || effect) ? ' title="'+[explanation,effect].filter(Boolean).join('；')+'"' : '') + '>'
             + '<span class="node-meta">'
             + (icon ? '<span class="node-state" aria-hidden="true"><span class="node-status-icon">'+icon+'</span></span>' : '')
             + (replaySound ? '<span class="node-replay" aria-hidden="true">🔊</span>'
                : owned ? '' : '<span class="cost">'+cost+'</span>') + '</span>'
             + '<span class="ic" aria-hidden="true">'+n.ic+'</span><span class="nm">'+n.n+'</span>'
             + (reason ? '<span class="node-lock-reason">'+reason+'</span>' : '') + '</button>'
             + (pactText ? '<small class="pact-note">'+pactText+'</small>' : '') + '</div>';
      });
      html += '</div></section>';
    });
    var scrollTop = grid.scrollTop;
    var active = document.activeElement;
    var focusedId = grid.contains(active) ? active.dataset.id : null;
    grid.innerHTML = html;
    grid.scrollTop = scrollTop;
    var els = grid.querySelectorAll('.node');
    for (var j = 0; j < els.length; j++){
      if (els[j].dataset.id === focusedId) els[j].focus({preventScroll:true});
      els[j].addEventListener('click', function(){
        if (S.over) return;
        var id = this.dataset.id;
        var selectedNode = NODES.find(function(n){ return n.id === id; });
        if (selectedNode && (selectedNode.cat === 'sym' || EvolutionScenes.forNode(selectedNode)) && ownedNode(S, id)) {
          playEvolutionScene(selectedNode);
          return;
        }
        var trackChallenge = challenge && S.started;
        if (trackChallenge) challenge.update(S.day, Math.floor(S.dna));
        if (buyNode(S, id)) {
          evolutionPurchasedFeedback(id);
          this.classList.remove('can');
          renderNodes(); animatePurchasedNode(id); updateHud();
        }
      });
    }
  }

  var responseLog = document.getElementById('responseLog');
  var responseList = document.getElementById('responseList');
  function renderResponseReports(){
    responseLog.hidden = S.responseReports.length === 0;
    if (responseList.childElementCount === S.responseReports.length) return;
    responseList.replaceChildren(...S.responseReports.slice().reverse().map(function(report){
      var item = document.createElement('li');
      var title = document.createElement('strong');
      title.textContent = '第 ' + report.day + ' 天 · ' + report.agency + ' · ' + report.title;
      item.append(title);
      if (report.detail) {
        var detail = document.createElement('p');
        detail.textContent = report.detail;
        item.append(detail);
      }
      return item;
    }));
  }

  function fillData(){
    if(S.demon){renderEvolutionObservations();DemonUI.render(S);return;}
    if(S.covid){renderEvolutionObservations();CovidGameUI.render(S,S.covid.selected);return;}
    var st = stats(S);
    document.getElementById('dPatho').textContent = (S.named ? S.name + ' · ' + S.p.name : '待定性') + ' · ' + S.rules.name;
    document.getElementById('dDay').textContent = Math.floor(S.day);
    document.getElementById('dStoryStage').textContent = !S.started ? '等待开局'
      : !S.firstHumanCase ? '动物宿主'
      : !S.reportedCount ? '尚未通报' : '疫情公开';
    var startRuleRow = document.getElementById('dStartRuleRow');
    if (startRuleRow) {
      var rule = S.startRule;
      startRuleRow.hidden = !rule;
      if (rule) {
        var status = startRuleHint(rule);
        if (rule.goldTarget) status = S.startGold === rule.goldTarget ? '已领取 ' + rule.goldReward + ' 点'
          : '金泡 ' + S.startGold + ' / ' + rule.goldTarget + '，集齐奖励 ' + rule.goldReward + ' 点';
        if (rule.discount) status = S.nextUpgradeDiscount ? '折扣待使用' : '折扣已使用';
        document.getElementById('dStartRule').textContent = rule.name + ' · ' + status;
      }
    }
    document.getElementById('dInf').textContent = fmt2(S.inf);
    document.getElementById('dObjective').textContent = (100*S.dead/S.totalPop).toFixed(1) + '% / 95% · ' + S.ctryCount + '/' + S.cs.length + ' 国';
    var hospitalData = document.getElementById('dHospital');
    if (hospitalData) hospitalData.textContent = fmt2(storyHospitalized(S));
    document.getElementById('dDead').textContent = fmt2(S.dead);
    document.getElementById('dRecovered').textContent = fmt2(S.recovered || 0);
    document.getElementById('dReinfections').textContent = fmt2(S.reinfections || 0);
    document.getElementById('dCtry').textContent = S.ctryCount + ' / ' + MAPDATA.countries.length;
    document.getElementById('dResponse').textContent = S.globalEmergency
      ? '联合应急 · 解药研发提速 ' + Math.round(GLOBAL_EMERGENCY_CURE_BONUS * 100) + '%'
      : S.cureOn ? '世卫协调 · 联合研发'
      : S.reportedCount ? '已公开通报 ' + S.reportedCount + ' 国'
      : S.firstHumanCase ? '尚无公开通报' : S.started ? '尚无人类病例通报' : '尚未开始';
    document.getElementById('dReportedCountries').textContent = (S.reportedCount || 0) + ' / ' + MAPDATA.countries.length;
    var response = countryResponseSummary(S);
    document.getElementById('dResponseLevels').textContent = '监测 ' + response.counts[1]
      + ' · 协同 ' + response.counts[2] + ' · 应急 ' + response.counts[3];
    document.getElementById('dResponseBonus').textContent = '+' + (response.bonus * 100).toFixed(2)
      + '%' + (S.cureOn ? ' · 生效中' : ' · 待联合研发启动');
    document.getElementById('dBlockedEvents').textContent = S.blockedEvents + ' 次';
    renderResponseReports();
    var motherData = document.getElementById('dMotherHealth');
    if (motherData) {
      var status = motherStatus(S);
      motherData.textContent = S.started ? Math.ceil(status.health) + '% · ' + status.source : '待开局';
    }
    var nextMapReward = MAP_REWARDS[S.mapRewardIndex];
    var mapRewardRow = document.getElementById('dMapReward');
    if (mapRewardRow) mapRewardRow.textContent = nextMapReward
      ? Math.ceil(S.cs.length * nextMapReward.coverage / 100) + ' 个国家 · +' + nextMapReward.points + ' 点'
      : '已领齐';
    document.getElementById('dCure').textContent = cureReadout();
    document.getElementById('dCureRate').textContent = S.cureOn ? (S.cureRate||0).toFixed(2) + '% / 天' : '—';
    var cureEta = document.getElementById('dCureEta');
    if (cureEta) {
      var daysLeft = S.cureOn && S.cureRate > 0 ? Math.ceil((100 - S.cure) / S.cureRate) : null;
      cureEta.textContent = S.over ? '本局已结束' : (daysLeft === null ? '—' : '约 ' + daysLeft + ' 天完成');
    }
    document.getElementById('dShare').textContent = cumulativeReadout();
    document.getElementById('dNote').textContent =
      '基础传染 ' + Math.round(st.inf) + ' · 严重性 ' + Math.round(st.sev) + ' · 致死性 ' + Math.round(st.let)
      + ' · 已进化 ' + Object.keys(S.owned).length + ' / ' + NODES.filter(n=>scenarioNode(S,n)).length;
    renderEvolutionObservations();
    renderTransmissionData();
  }

  function renderNewsLog(){
    var log = document.getElementById('newsLog'), list = document.getElementById('newsList');
    log.hidden = S.news.length === 0;
    list.replaceChildren.apply(list, S.news.map(function(entry){
      var item = document.createElement('li');
      item.textContent = entry;
      return item;
    }));
  }

  /* ------- 突发新闻 ------- */
  var flashEl = document.getElementById('flash'), fTag = document.getElementById('fTag');
  var fTitle = document.getElementById('fTitle'), fBody = document.getElementById('fBody'), flashBusy = false;
  function tickFlash(){
    if (flashBusy || !S.flash || !S.flash.length) return;
    var f = S.flash.shift();
    flashBusy = true;
    fTag.textContent = f.tag;
    fTitle.textContent = f.title;
    fBody.textContent = f.body;
    flashEl.style.display = 'block';
    if (audio && !S.over) audio.play('news');
    flashEl.style.animation = 'none';
    void flashEl.offsetWidth;
    flashEl.style.animation = '';
    clearInterval(tickFlash.t);
    var remaining = f.kind === 'news' ? 4500 : 6500, lastFrame = performance.now();
    tickFlash.t = setInterval(function(){
      var now = performance.now();
      if (!gameClockPaused()) remaining -= Math.min(400, now - lastFrame);
      lastFrame = now;
      if (remaining <= 0 || S.over) {
        flashEl.style.display = 'none'; flashBusy = false;
        clearInterval(tickFlash.t);
      }
    }, 200);
  }
  flashEl.addEventListener('click', function(){
    flashEl.style.display = 'none'; flashBusy = false; clearInterval(tickFlash.t);
  });

  /* ------- 地图点击 ------- */
  function pointInRing(px, py, ring, proj){
    var inside = false;
    for (var i = 0, j = ring.length - 1; i < ring.length; j = i++){
      var a = proj(ring[i][0], ring[i][1]), b = proj(ring[j][0], ring[j][1]);
      if ((a[1] > py) !== (b[1] > py) && px < (b[0]-a[0]) * (py-a[1]) / (b[1]-a[1]) + a[0]) inside = !inside;
    }
    return inside;
  }

  var HITBOX = null;
  function hitTest(px, py){
    if (px < mapX || px > mapX + mapWidth || py < mapY || py > mapY + mapHeight) return -1;
    if (!HITBOX){
      HITBOX = MAPDATA.countries.map(function(c){
        var b=[1e9,-1e9,1e9,-1e9];
        for (var r=0;r<c.r.length;r++) for (var k=0;k<c.r[r].length;k++){
          var lon=c.r[r][k][0], lat=c.r[r][k][1];
          if (lon<b[0]) b[0]=lon; if (lon>b[1]) b[1]=lon;
          if (lat<b[2]) b[2]=lat; if (lat>b[3]) b[3]=lat;
        }
        return {b:b, area:(b[1]-b[0])*(b[3]-b[2])};
      });
    }
    // 反投影到经纬度
    var lon = (px - mapX) / mapWidth * 360 - 180;
    var my = M0 - (py - mapY) / mapHeight * (M0 - M1);
    var lat = (2 * Math.atan(Math.exp(my)) - Math.PI / 2) * 180 / Math.PI;
    var best = -1, bestArea = 1e18;
    for (var i=0;i<MAPDATA.countries.length;i++){
      var hb = HITBOX[i];
      if (lon < hb.b[0] || lon > hb.b[1] || lat < hb.b[2] || lat > hb.b[3]) continue;
      var c = MAPDATA.countries[i], inside = false;
      for (var r2=0;r2<c.r.length;r2++){
        var ring = c.r[r2];
        for (var a=0, b2=ring.length-1; a<ring.length; b2=a++){
          var x1=ring[a][0], y1=ring[a][1], x2=ring[b2][0], y2=ring[b2][1];
          if ((y1>lat)!==(y2>lat) && lon < (x2-x1)*(lat-y1)/(y2-y1)+x1) inside = !inside;
        }
      }
      if (inside && hb.area < bestArea) { bestArea = hb.area; best = i; }
    }
    if (best < 0){
      var near = 16, nb2 = -1;
      for (var k2=0;k2<MAPDATA.countries.length;k2++){
        var cc = MAPDATA.countries[k2], pp = project(cc.c[0], cc.c[1]);
        var d2 = Math.sqrt(Math.pow(pp[0]-px,2)+Math.pow(pp[1]-py,2));
        if (d2 < near){ near = d2; nb2 = k2; }
      }
      best = nb2;
    }
    return best;
  }

  var startConfirm = document.getElementById('startConfirm');
  var startConfirmCountry = document.getElementById('startConfirmCountry');
  var startRulePreview = document.getElementById('startRulePreview');
  var pendingStart = -1;

  function finishStart(confirmed){
    var idx = pendingStart;
    pendingStart = -1;
    if (idx < 0) return;
    if (!confirmed) {
      picked = -1;
      render();
      return;
    }
    var rule = startRuleFor(idx);
    if (rule) {
      S.startRule = rule;
      S.startGold = 0;
      if (rule.points > 0) creditDna(S, rule.points);
      else S.dna = Math.max(0, S.dna + rule.points);
      S.nextUpgradeDiscount = rule.discount || 0;
    }
    startOne(S, idx);
    lastAircraftFrame = null;
    if (challenge) challenge.start();
    if (audio) audio.play('start');
    if (guide) guide.setStage('collect');
    picked = idx; showInfo = idx;
    updateHud(); renderNodes(); render(); showCountry(idx);
  }

  startConfirm.addEventListener('submit', function(event){
    event.preventDefault();
    var confirmed = event.submitter && event.submitter.value === 'start';
    startConfirm.close();
    finishStart(confirmed);
  });

  document.addEventListener('keydown', function(event){
    if (event.key !== 'Escape' || !startConfirm.open || document.getElementById('guideHelp').contains(event.target)) return;
    event.preventDefault();
    startConfirm.close();
    finishStart(false);
  });

  var lastCountryTap = null;
  document.addEventListener('pointerdown', function(e){
    if (e.target !== canvas) lastCountryTap = null;
  });
  canvas.addEventListener('click', function(e){
    var rect = canvas.getBoundingClientRect();
    var px = (e.clientX - rect.left) * W / rect.width;
    var py = (e.clientY - rect.top) * H / rect.height;
    var idx = hitTest(px, py);
    if (idx < 0) { lastCountryTap = null; return; }
    if (!S.started && S.phase === 'pick'){
      lastCountryTap = null;
      pendingStart = picked = idx;
      startConfirmCountry.textContent = S.cs[idx].n;
      var setupCountry = S.cs[idx], setupProfile = countryTransmissionProfile(setupCountry);
      var bestPath = Object.keys(setupProfile.fits).sort(function(a,b){return setupProfile.fits[b]-setupProfile.fits[a];})[0];
      var grade = function(v){return v>=0.7?'强':v>=0.45?'中':'弱';};
      document.getElementById('startCountryProfile').textContent = '医疗'+grade(setupProfile.care)+' · 响应'+grade(setupProfile.response)+' · 卫生'+grade(setupProfile.hygiene)+' · 空港'+setupCountry.air+' 海港'+setupCountry.sea+' · '+PATHWAYS[bestPath].name+'适配';
      if (startRulePreview) {
        var rule = startRuleFor(idx);
        startRulePreview.hidden = false;
        startRulePreview.textContent = (S.originType === 'animal' ? '动物宿主起始' : '首例 1 人')
          + (rule ? ' · ' + (rule.discount ? '首项 −' + rule.discount + ' DNA' : rule.points > 0 ? 'DNA +' + rule.points : rule.goldTarget ? '收集奖励' : '基础开局') : '');
      }
      render();
      if (!startConfirm.open) startConfirm.show();
      return;
    }
    if (!S.started) return;
    var now = performance.now();
    var doubleTap = lastCountryTap && lastCountryTap.idx === idx && now - lastCountryTap.time <= 500
      && Math.hypot(e.clientX - lastCountryTap.x, e.clientY - lastCountryTap.y) <= 24;
    lastCountryTap = doubleTap ? null : {idx:idx, time:now, x:e.clientX, y:e.clientY};
    if (!doubleTap) return;
    picked = idx; showInfo = idx; render(); showCountry(idx);
  });

  var cinfo = document.getElementById('cinfo');
  function renderCountry(idx){
    if(S.demon){cinfo.innerHTML=DemonUI.country(S,idx);return;}
    if(S.covid){S.covid.selected=idx;cinfo.innerHTML=CovidGameUI.country(S,idx);return;}
    var c = S.cs[idx];
    var response = COUNTRY_RESPONSES[c.responseLevel || 0];
    var nextResponse = nextCountryResponse(S, c);
    var responseEffect = c.responseLevel === 3 ? '红泡事件已拦截'
      : '红泡事件效果 −' + Math.round((1 - response.eventMultiplier) * 100) + '%';
    var clName = {cold:'寒冷', hot:'炎热', arid:'干旱', temp:'温带'}[c.cl] || '温带';
    cinfo.innerHTML = '<h4>'+c.n+'</h4><div class="g">'
      + '<span><em>人口</em> <b>'+fmt2(c.pop)+'</b></span>'
      + '<span><em>感染</em> <b>'+fmt2(c.inf)+'</b></span>'
      + (c.reportedAt != null ? '<span><em>病例通报</em> <b>已发布</b></span>' : '<span><em>病例通报</em> <b>尚未公开</b></span>')
      + '<span><em>死亡</em> <b>'+fmt2(c.dead)+'</b></span>'
      + '<span><em>康复</em> <b>'+fmt2(c.recovered || 0)+'</b></span>'
      + '<span><em>气候</em> <b>'+clName+'</b></span>'
      + '<span><em>医疗资源（本局）</em> <b>'+(c.hc*100).toFixed(0)+'</b></span>'
      + '<span><em>机场</em> <b>'+c.air+'</b> · <em>港口</em> <b>'+c.sea+'</b></span>'
      + (transportClosed(c, 'air')?'<span style="color:#ff9a7a"><em>机场</em> <b>已关闭</b></span>':'')
      + (transportClosed(c, 'sea')?'<span style="color:#ff9a7a"><em>港口</em> <b>已封锁</b></span>':'')
      + (transportClosed(c, 'land')?'<span style="color:#ff9a7a"><em>陆路</em> <b>已封闭</b></span>':'')
      + (c.storyClosure?'<span><em>人类措施</em> <b>联合隔离生效</b></span>':'')
      + (c.reportedAt != null ? '<span><em>当前措施</em> <b>' + response.name + '</b></span>'
        + '<span>' + responseEffect + '</span>' : '<span><em>官方措施</em> <b>未启动</b></span>')
      + (nextResponse ? '<span class="country-condition"><em>升级条件</em> ' + nextResponse.condition + '</span>' : '')
      + '<span class="country-condition">' + countryPathwayHint(c) + '</span>'
      + '<span><em>本地新增</em> <b>约 ' + rateText(!S.firstHumanCase || S.over ? 0 : transmissionSnapshot(S,c).dailyNew) + ' / 天</b></span>'
      + '</div>';
  }

  function showCountry(idx){
    dismissBubbleLegend();
    renderCountry(idx);
    cinfo.style.display = 'block';
    var feedback = document.getElementById('bubbleFeedback');
    feedback.hidden = true;
    clearTimeout(showCountry.t);
    showCountry.t = setTimeout(function(){
      cinfo.style.display='none'; showInfo=-1; feedback.hidden=false;
    }, 4000);
  }

  /* ------- 速度 ------- */
  var spBtns = document.querySelectorAll('.spd button');
  for (var s2 = 0; s2 < spBtns.length; s2++){
    spBtns[s2].setAttribute('aria-pressed', String(+spBtns[s2].dataset.s === S.speed));
    spBtns[s2].addEventListener('click', function(){
      if (S.over) return;
      S.speed = +this.dataset.s;
      for (var k = 0; k < spBtns.length; k++) {
        var selected = spBtns[k] === this;
        spBtns[k].classList.toggle('on', selected);
        spBtns[k].setAttribute('aria-pressed', String(selected));
      }
      if (S.speed === 0) updateHud();
    });
  }

  /* ------- 开局选择 ------- */
  var cardsEl = document.getElementById('pathoCards');
  var pickBtn = document.getElementById('btnPick');
  var pathogenName = document.getElementById('pathogenName');
  var initialSetup = window.GameSetup ? window.GameSetup.release() : null;
  var chosen = null;
  var pathogenProgress = window.GamePathogenProgress;
  var order = ['demon','covid','bacteria','virus','fungus','parasite'];
  function canSelectPathogen(pid){
    return pid === 'demon' || pid === 'covid' || (pathogenProgress ? pathogenProgress.isUnlocked(pid) : pid === 'bacteria');
  }
  cardsEl.innerHTML = order.map(function(k,index){
    var p = PATHOGENS[k];
    var unlocked = canSelectPathogen(k), cleared = pathogenProgress && pathogenProgress.isCleared(k);
    var requirement = unlocked ? '' : '先通关' + PATHOGENS[order[index-1]].name;
    return '<button type="button" class="card'+(unlocked ? '' : ' pathogen-locked')+'" aria-pressed="false" aria-disabled="'+!unlocked+'"'
      + (unlocked ? '' : ' disabled') + ' data-k="'+k+'" aria-label="'+p.name+'，'+p.desc+(requirement ? '，'+requirement : '')+(cleared ? '，已通关' : '')+'">'
      + '<span class="ci" aria-hidden="true">'+p.ic+'</span><span class="cm">'
      + '<b>'+p.name+(cleared ? '<i class="pathogen-cleared" aria-hidden="true" title="已通关">🏆</i>' : '')+'</b>'
      + '<span>'+p.desc+'</span>'+(requirement ? '<span class="pathogen-requirement">'+requirement+'</span>' : '')+'</span></button>';
  }).join('');
  var cards = cardsEl.querySelectorAll('.card');
  for (var c2 = 0; c2 < cards.length; c2++){
    cards[c2].addEventListener('click', function(){
      if (!canSelectPathogen(this.dataset.k)) return;
      chosen = this.dataset.k;
      for (var k = 0; k < cards.length; k++) {
        var selected = cards[k] === this;
        cards[k].classList.toggle('on', selected);
        cards[k].setAttribute('aria-pressed', String(selected));
      }
      pickBtn.disabled = false;
      pickBtn.textContent = chosen==='covid'?'开始游戏':'选择起始国家';
      document.getElementById('covidScenarioOptions').hidden=chosen!=='covid';
      updateDifficulty();
    });
  }
  var diffSel = initialSetup ? initialSetup.difficulty : 'normal';
  var diffNote = document.getElementById('diffNote');
  var diffBtns = document.querySelectorAll('#diffRow button');

  function updateDifficulty(){
    for (var k = 0; k < diffBtns.length; k++) {
      var selected = diffBtns[k].dataset.d === diffSel;
      diffBtns[k].classList.toggle('on', selected);
      diffBtns[k].setAttribute('aria-pressed', String(selected));
    }
    if (window.DemonUI) DemonUI.renderHonors(chosen==='demon');
    var wallet = chosen ? '基础开局有 ' + campaignRules(chosen,diffSel).openingDna + ' 点 DNA。' : '';
    diffNote.textContent = wallet + (chosen==='covid'?'从中国开始，留意解药进度。':chosen==='demon'?{
      easy:'附身从一名宿主开始。简单难度提供完整的扩张奖励。',
      normal:'扩张奖励为简单的 82%。留意驱魔进度，在拓展路线和干扰研发之间分配 DNA。',
      hard:'扩张奖励为简单的 65%。痛苦和憎恨的后期誓约只能选一个，记得为破印留出 DNA。'
    }[diffSel]:DIFFICULTIES[diffSel].note);
  }

  for (var d1 = 0; d1 < diffBtns.length; d1++){
    diffBtns[d1].addEventListener('click', function(){
      diffSel = this.dataset.d;
      updateDifficulty();
    });
  }
  updateDifficulty();
  if (initialSetup && initialSetup.chosen) {
    var initialCard = cardsEl.querySelector('[data-k="' + initialSetup.chosen + '"]');
    if (initialCard && !initialCard.disabled) initialCard.click();
  }

  document.querySelector('.dname').addEventListener('click', function(){
    if (!S.started) return;
    var v = prompt(S.named ? '更改显示名称' : '预设名称，定性后公开', S.named ? S.name : S.pendingName);
    if (v && v.trim()) {
      S.pendingName = v.trim().slice(0, 12);
      if (S.named) S.name = S.pendingName;
      updateHud();
    }
  });

  pickBtn.addEventListener('click', function(){
    if (!chosen || !canSelectPathogen(chosen)) return;
    if(chosen==='covid'&&(!window.CovidGame||!window.CovidGameUI)){document.getElementById('covidBoot').textContent='新冠场景文件尚未就绪，请刷新后重试。';return;}
    setMobilePanel(false);
    S = newGame(chosen, undefined, diffSel);
    S.originType = ['covid','demon'].includes(chosen)?'human':Math.random() < 1 / 3 ? 'animal' : 'human';
    if(chosen==='covid')S.covidChapter=document.getElementById('covidChapter').value;
    bubbleClock = 0;
    if (mapEffects) mapEffects.clear();
    effectsVisible = false;
    mapEffectsTime = 0;
    if (pathogenName) S.pendingName = pathogenName.value.trim().slice(0, 12);
    if (S.diff === 'normal') startRuleOffset = Math.floor(Math.random() * START_RULES.length);
    S.phase = 'pick';
    if(chosen==='covid'){startOne(S,MAPDATA.countries.findIndex(c=>c.n==='中国'));picked=S.motherCountry;showInfo=-1;document.getElementById('app').classList.add('covid-scenario');if(guide)guide.setStage('done');if(audio)audio.play('start');}
    document.getElementById('dn').textContent = S.name;
    document.getElementById('startScreen').style.display = 'none';
    resize();
    renderNodes(); updateHud(); render();
  });

  var lastCovidSave=0;
  function saveCovid(){if(!S.covid&&!S.demon)return false;try{var adapter=S.demon?DemonGame:CovidGame;localStorage.setItem(adapter.KEY,adapter.serialize(S));document.getElementById('covidSaveStatus').textContent='';return true;}catch(_){document.getElementById('covidSaveStatus').textContent='保存失败，请勿关闭页面。';return false;}}
  var covidResume=document.getElementById('covidResume');
  try{covidResume.hidden=!localStorage.getItem(CovidGame.KEY);if(covidResume.hidden&&localStorage.getItem('plague-covid-run-v5'))document.getElementById('covidBoot').textContent='旧独立模式存档已保留。选择新冠肺炎开启整合版新局。';}catch(_){}
  covidResume.addEventListener('click',function(){
    try{S=CovidGame.restore(localStorage.getItem(CovidGame.KEY));}
    catch(error){document.getElementById('covidBoot').textContent=error.message;return;}
    setMobilePanel(false);lastOver=false;nodeSig='';availabilitySig='';cat='tra';
    picked=S.motherCountry;showInfo=-1;bubbleClock=0;lastT=0;
    document.getElementById('app').classList.add('covid-scenario');
    document.getElementById('startScreen').style.display='none';
    if(guide)guide.setStage('done');resize();renderNodes();updateHud();render();
  });
  var demonResume=document.getElementById('demonResume');
  try{demonResume.hidden=!localStorage.getItem(DemonGame.KEY);}catch(_){}
  document.getElementById('resumeSaves').hidden=covidResume.hidden&&demonResume.hidden;
  demonResume.addEventListener('click',function(){
    try{S=DemonGame.restore(localStorage.getItem(DemonGame.KEY));}catch(error){document.getElementById('covidBoot').textContent=error.message;return;}
    setMobilePanel(false);lastOver=false;nodeSig='';availabilitySig='';cat='tra';picked=S.motherCountry;showInfo=-1;bubbleClock=0;lastT=0;
    document.getElementById('startScreen').style.display='none';if(guide)guide.setStage('done');resize();renderNodes();updateHud();render();
  });
  document.getElementById('covidReturn').addEventListener('click',function(){if(saveCovid())location.reload();});
  window.addEventListener('pagehide',saveCovid);
  document.addEventListener('visibilitychange',function(){if(document.hidden)saveCovid();});
  document.getElementById('covidInspect').addEventListener('click',function(){document.getElementById('endScreen').style.display='none';Array.from(tabs).find(function(tab){return tab.dataset.cat==='data';}).click();});

  document.getElementById('btnAgain').addEventListener('click', function(){
    location.reload();
  });

  /* ------- 结束 ------- */
  var lastOver = false;
  function checkEnd(){
    if (S.over && !lastOver){
      lastOver = true;
      setMobilePanel(false);
      closeEvolutionObservations(S);
      var finale = S.demon && S.win ? DemonUI.finale(S) : null;
      var endArt = document.getElementById('demonFinale');
      endArt.hidden = !finale;
      if (finale) {
        DemonUI.recordClear(finale,S.diff);
        endArt.className = 'demon-finale acted fx-' + finale.pose;
        endArt.innerHTML = EvolutionScenes.art(finale.pose);
      }
      if (audio) {
        audio.setMusic(false);
        audio.play(finale ? finale.cue : S.win ? 'win' : 'lose');
      }
      var tEl = document.getElementById('endTitle');
      tEl.textContent = (S.covid||S.demon) ? S.resultTitle : S.win ? '游戏胜利' : '游戏失败';
      tEl.className = S.win ? 'win' : 'loss';
      document.getElementById('endSub').textContent = finale ? finale.route + ' · 第 ' + Math.floor(S.day) + ' 天通关' : S.win ? '达成目标' : '失败原因';
      document.getElementById('endReason').textContent = finale ? finale.caption : S.reason || (S.win ? '全球死亡达到 95%，所有国家均已受到波及。' : '未能维持传播，本局结束。');
      var unlockNotice = document.getElementById('pathogenUnlockNotice');
      var progressResult = !S.covid && pathogenProgress && pathogenProgress.recordResult(S);
      unlockNotice.hidden = !!S.covid || !!S.demon || !(S.win && (!progressResult || progressResult.newlyCleared || !progressResult.saved));
      if (!unlockNotice.hidden) {
        unlockNotice.textContent = !progressResult || !progressResult.saved ? '本局通关完成，但未能保存解锁进度'
          : progressResult.unlocked ? PATHOGENS[progressResult.unlocked].ic + ' ' + PATHOGENS[progressResult.unlocked].name + '现已开放，下局可选'
          : progressResult.complete ? '🏆 全部病原体已通关' : '🏆 本次通关已记录';
        if (progressResult && progressResult.storage === 'sessionStorage') unlockNotice.textContent += '（仅本标签页保存）';
      }
      document.getElementById('endStats').innerHTML =
        '存活天数 <b>' + Math.floor(S.day) + '</b><br>'
        + '累计感染 <b>' + cumulativeReadout() + '</b> · 当前感染 <b>' + fmt2(S.inf) + '</b><br>'
        + '康复 <b>' + fmt2(S.recovered || 0) + '</b> · 死亡 <b>' + fmt2(S.dead) + '</b><br>'
        + '感染国家 <b>' + S.ctryCount + '/' + MAPDATA.countries.length + '</b>'
        + ' · 解药 <b>' + (S.cure >= 100 ? '100%' : cureReadout()) + '</b><br>'
        + '母体生命 <b>' + Math.ceil(motherHealth(S)) + '%</b>';
      if(S.covid){var china=S.covid.cs[S.covid.origin];document.getElementById('endStats').innerHTML='全球存活 <b>'+fmt2(Math.max(0,S.totalPop-S.dead))+'</b> · 全球死亡 <b>'+fmt2(S.dead)+'</b><br>中国累计感染人次 <b>'+fmt2(china.total)+'</b><br>中国死亡（模型） <b>'+fmt2(china.dead)+'</b><br>全球传播覆盖 <b>'+S.ctryCount+'/'+S.cs.length+'</b> · 已进化 <b>'+Object.keys(S.owned).length+'</b> 项';}
      if (challenge) challenge.end(S.day, Math.floor(S.dna));
      updateHud();
      if (strategyUI && S.strategy) strategyUI.showEnding(GameStrategy.ending(S.strategy, strategyContext(S)));
      document.getElementById('covidInspect').hidden=!(S.covid||S.demon);
      if(S.demon)document.getElementById('endStats').innerHTML=DemonUI.endStats(S);
      if(S.covid||S.demon)saveCovid();
      var endScreen = document.getElementById('endScreen');
      endScreen.style.display = 'flex';
      endScreen.querySelector('.result-detail').focus({preventScroll:true});
    }
  }

  setInterval(function(){ if (S.over) checkEnd(); }, 300);

  var hudTimer = setInterval(function(){
    if (audio && soundToggle) updateSoundToggle();
    updateHud();
    if (!S.over && !gameClockPaused()) tickFlash();
    if (!S.over) renderNodes();
    if (S.over) checkEnd();
  }, 400);

  window.addEventListener('resize', resize);
  if (window.ResizeObserver) new ResizeObserver(function(){ resize(); }).observe(wrap);
  resize();
  renderNodes();
  requestAnimationFrame(loop);
})();
