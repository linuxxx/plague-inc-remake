/* ================= 瘟疫公司 · 复刻版 (game engine) ================= */
//<SIM>
var BAL = {
  r0: 0.00145,             // 病毒基本传染系数（乘 传染性）
  kLand: 0.0045,          // 陆路跨境
  kAir: 0.055,            // 空港
  kSea: 0.035,            // 海港
  deathCoef: 0.00045,     // 致死系数
  cureBase: 0.15,
  cureNoticeSev: 8,       // 严重性超过此值，各国开始重视
  bubbleDays: 3.2,        // 气泡按游戏天数出现，各倍速一致。
  daySec: 1.4             // 1× 时一天多少秒
};

var DIFFICULTIES = {
  easy: { name:'简单', points:5, costMul:1, cureMul:0.72, note:'开局有 5 点基因点数，解药研发较慢。' },
  normal: { name:'普通', points:3, costMul:1.25, cureMul:1.68, latePressure:1.12, openingDays:32, note:'观察期后有 32 天完成进化。解药达到 45% 后加速。' },
  hard: { name:'困难', points:3, costMul:1.35, cureMul:1.90, openingDays:24, note:'观察期后有 24 天完成进化。进化更贵，解药研发最快。' }
};
var OPENING_OBSERVATION_DAYS = 6;
var OPENING_PRESSURE_END = 60;
var OPENING_PRESSURE_WARNING = 8;
var EVOLUTION_OBSERVATION_DAYS = 8;
var EVOLUTION_OBSERVATION_LIMIT = 3;
var WHO_RESPONSE_COUNTRIES = 20;
var GLOBAL_EMERGENCY_COUNTRIES = 100;
var GLOBAL_EMERGENCY_CURE_BONUS = 0.10;
var COUNTRY_RESPONSES = [
  {name:'尚未响应', bonus:0, eventMultiplier:1},
  {name:'病例监测', bonus:0.03, eventMultiplier:0.75},
  {name:'协同应对', bonus:0.10, eventMultiplier:0.40},
  {name:'应急动员', bonus:0.20, eventMultiplier:0}
];
var MAP_REWARDS = [
  {coverage:2, points:1}, {coverage:5, points:2}, {coverage:10, points:2},
  {coverage:20, points:3}, {coverage:35, points:3}, {coverage:50, points:4},
  {coverage:70, points:4}, {coverage:90, points:5}, {coverage:100, points:6}
];
var SYSTEM_UPGRADES = [null,
  {points:12, evolutions:1},
  {points:30, evolutions:3},
  {points:60, evolutions:5},
  {points:100, evolutions:8}
];

var PATHOGENS = {
  bacteria: { name:'细菌', ic:'🦠', inf:8,  sev:1, let:1, mut:0.005, dna:1.00,
    desc:'标准病原体。各项均衡，最容易上手，也最考验节奏。' },
  virus:    { name:'病毒', ic:'🧬', inf:11, sev:2, let:2, mut:0.022, dna:0.95,
    desc:'基因极不稳定，会频繁自发突变。省下买症状的基因点数，但严重性也压不住。' },
  fungus:   { name:'真菌', ic:'🍄', inf:6,  sev:2, let:1, mut:0.003, dna:1.10,
    desc:'孢子扩散，跨洲传播极慢。想出海必须先点出空港/水源相关的传播。' },
  parasite: { name:'寄生虫', ic:'🪱', inf:7,  sev:4, let:3, mut:0.007, dna:1.00,
    desc:'致死潜力较高，出现带致死效果的症状后才会发挥。适合慢慢养、最后一击。' }
};

var NODES = [
 // ---- 传播 ----
 {id:'air1', cat:'tra', group:'空气传播', n:'空气传播一级',  ic:'💨', c:4,  inf:3, req:[]},
 {id:'air2', cat:'tra', group:'空气传播', n:'空气传播二级', ic:'💨', c:9,  inf:5, req:['air1']},
 {id:'air3', cat:'tra', group:'空气传播', n:'空气传播三级', ic:'🌪️', c:16, inf:8, air:0.25, req:['air2'], systemLevel:5},
 {id:'wat1', cat:'tra', group:'水源传播', n:'水源传播一级',  ic:'💧', c:4,  inf:3, sea:0.15, req:[]},
 {id:'wat2', cat:'tra', group:'水源传播', n:'水源传播二级', ic:'💧', c:10, inf:5, sea:0.25, req:['wat1']},
 {id:'wat3', cat:'tra', group:'水源传播', n:'水源传播三级', ic:'🌊', c:15, inf:7, req:['wat2'], systemLevel:5},
 {id:'live1',cat:'tra', group:'动物接触', n:'牲畜接触一级', ic:'🐄', c:5,  inf:3, req:[]},
 {id:'live2',cat:'tra', group:'动物接触', n:'牲畜接触二级', ic:'🐄', c:11, inf:5, req:['live1'], systemLevel:3},
 {id:'live3',cat:'tra', group:'动物接触', n:'牲畜接触三级', ic:'🐖', c:14, inf:6, req:['live2'], systemLevel:4},
 {id:'rod1', cat:'tra', group:'动物接触', n:'鼠类接触一级', ic:'🐀', c:5,  inf:3, req:[]},
 {id:'rod2', cat:'tra', group:'动物接触', n:'鼠类接触二级', ic:'🐀', c:10, inf:5, req:['rod1']},
 {id:'ins1', cat:'tra', group:'虫媒传播', n:'虫媒传播一级', ic:'🦟', c:6,  inf:4, hot:0.15, req:[]},
 {id:'ins2', cat:'tra', group:'虫媒传播', n:'虫媒传播二级', ic:'🦟', c:11, inf:5, req:['ins1'], systemLevel:3},
 {id:'ins3', cat:'tra', group:'虫媒传播', n:'虫媒传播三级', ic:'🪰', c:14, inf:6, req:['ins2'], systemLevel:4},
 {id:'blo1', cat:'tra', group:'血液传播', n:'血液传播一级',  ic:'🩸', c:7,  inf:4, req:[]},
 {id:'blo2', cat:'tra', group:'血液传播', n:'血液传播二级', ic:'🩸', c:13, inf:6, req:['blo1'], systemLevel:3},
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
 {id:'env',   cat:'abi', group:'综合适应', n:'环境适应', ic:'🌍', c:9,  cold:0.15, hot:0.15, arid:0.2, req:['cold1','heat1']},
 {id:'arid1', cat:'abi', group:'耐旱', n:'耐旱一级',   ic:'🏜️', c:6,  arid:0.35, req:[]},
 {id:'arid2', cat:'abi', group:'耐旱', n:'耐旱二级',  ic:'🏜️', c:11, arid:0.40, req:['arid1'], systemLevel:3}
];

function newGame(pid, startIdx, diff) {
  var p = PATHOGENS[pid];
  if (diff !== 'easy' && diff !== 'hard') diff = 'normal';
  var rules = DIFFICULTIES[diff];
  var cs = MAPDATA.countries.map(function(c, i){
    return { i:i, n:c.n, pop:c.pop, cl:c.cl, w:c.w, hc:c.hc, air:c.air, sea:c.sea, x:c.c[0], y:c.c[1], nb:c.nb,
             inf:0, dead:0, everInf:false, reportedAt:null, responseLevel:0,
             airC:false, seaC:false, landC:false, storyClosure:false, mil:0 };
  });
  var s = {
    pid:pid, p:p, day:0, dna:rules.points, dnaEarned:0, purchasedEvolutions:0, systemLevel:1, speed:1, phase:'play',
    started:false, over:false, win:false, resultKind:null, cure:0, cureOn:false, storyResearchPace:1, coreDamage:0, originType:'human', firstHumanCase:false,
    inf:0, dead:0, cs:cs, mods:{inf:0,sev:0,let:0,cold:0,hot:0,arid:0,drug:0,harden:0,mut:0,air:0,sea:0,dna:0},
    owned:{}, purchasedEffects:{}, news:[], responseReports:[], blockedEvents:0, mapRewardIndex:0, ctryCount:0, totalPop:0,
    flash:[], mil:{}, peakShare:0, closedCount:0, bubbles:[], lastBubble:0, evolutionObservations:[], routeEvents:[],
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
  if (s.rules.openingDays) refreshOpeningPressure(s);
  if (s.originType === 'animal') {
    addNews(s, s.cs[idx].n + '进入动物异常调查剧情。目前尚无人类病例，调查期为 6 个游戏日。');
  } else introduceFirstCase(s);
}

function introduceFirstCase(s) {
  if (s.firstHumanCase || s.over || !s.started) return;
  var c = s.cs[s.motherCountry];
  c.inf = 1;
  c.everInf = true;
  c.reportedAt = s.day;
  c.responseLevel = 1;
  s.inf = 1;
  s.ctryCount = 1;
  s.firstHumanCase = true;
  reportResponse(s, c.n + '卫生部门', '通报首例，病例监测启动');
  if (s.originType === 'animal') addNews(s, '动物异常调查阶段结束，' + c.n + '确认首例人类病例。人类病例阶段的进化项目已开放。');
}

function pushFlash(s, tag, title, body, priority) {
  var bulletin = { tag: tag, title: title, body: body };
  if (priority) {
    s.flash.unshift(bulletin);
    if (s.flash.length > 7) s.flash.pop();
  } else if (s.flash.length < 7) {
    s.flash.push(bulletin);
  }
}

function once(s, key, fn) {
  if (s.mil[key]) return;
  s.mil[key] = 1;
  fn();
}

function addNews(s, t) {
  s.news.unshift('第 ' + Math.floor(s.day) + ' 天 · ' + t);
  if (s.news.length > 12) s.news.pop();
  s.newsDirty = true;
}

function reportResponse(s, agency, title, detail) {
  s.responseReports.push({day:Math.floor(s.day), agency:agency, title:title, detail:detail});
  addNews(s, agency + ' · ' + title);
  if (detail) pushFlash(s, agency, title, detail, true);
}

function creditDna(s, amount) {
  if (amount <= 0) return;
  s.dna += amount;
  s.dnaEarned += amount;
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
  var reported = s.cs.filter(function(c){ return c.everInf; }).sort(function(a, b){
    if (a.i === s.motherCountry) return -1;
    if (b.i === s.motherCountry) return 1;
    return b.inf - a.inf || a.i - b.i;
  });
  return {day:s.day, over:s.over, win:s.win, resultKind:s.resultKind, diff:s.diff,
    cure:s.cure, cureOn:s.cureOn, cureRate:s.cureRate || 0, motherHealth:motherHealth(s), coreDamage:s.coreDamage, systemLevel:s.systemLevel,
    reportIds:reported.map(function(c){ return c.i; }),
    isolatedIds:s.cs.filter(countryIsolated).map(function(c){ return c.i; }),
    countries:s.cs, motherCountry:s.motherCountry, coverage:s.totalPop ? (s.inf + s.dead) / s.totalPop : 0,
    outcomeId:s.outcomeId, outcomeEvidence:s.outcomeEvidence || []};
}

function strategyPending(s) {
  return !!(s.strategy && s.strategy.pending && !s.over);
}

function dormantMother(s) {
  return !!(s.strategy && GameStrategy.isDormant(s.strategy));
}

function motherEvolutionLock(s, category) {
  return s.strategy ? GameStrategy.evolutionLock(s.strategy, strategyContext(s), category) : '';
}

function applyStrategyEffects(s, effects, actor) {
  (effects || []).forEach(function(effect){
    if (actor === 'mother' && effect.type !== 'news' && effect.type !== 'clear_bubbles') return;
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
    } else if (effect.type === 'core_damage') {
      var damage = Number(effect.amount);
      if (Number.isFinite(damage) && damage > 0) s.coreDamage = Math.min(100, s.coreDamage + damage);
    } else if (effect.type === 'bulletin') reportResponse(s, effect.agency, effect.title, effect.body);
    else if (effect.type === 'clear_bubbles') s.storyClearBubbles = true;
    else if (effect.type === 'news') addNews(s, effect.text);
  });
}

function checkStoryOutcome(s) {
  if (!s.strategy || s.over) return;
  var outcome = GameStrategy.outcome(s.strategy, strategyContext(s));
  if (!outcome) return;
  s.outcomeId = outcome.id;
  s.outcomeEvidence = outcome.evidence || [];
  endGame(s, false, outcome.reason, outcome.title, outcome.kind);
}

function chooseStrategy(s, optionId) {
  if (!s.started || s.over || !s.strategy) return false;
  var result = GameStrategy.choose(s.strategy, optionId, strategyContext(s));
  if (!result.ok) return false;
  applyStrategyEffects(s, result.effects, 'mother');
  checkStoryOutcome(s);
  return true;
}

function awardMapRewards(s) {
  var reward = MAP_REWARDS[s.mapRewardIndex];
  while (reward && s.ctryCount * 100 >= s.cs.length * reward.coverage) {
    creditDna(s, reward.points);
    addNews(s, '达到地图里程碑 ' + reward.coverage + '%，获得 ' + reward.points + ' 点基因点数。');
    s.mapRewardIndex++;
    reward = MAP_REWARDS[s.mapRewardIndex];
  }
}

function canUpgradeSystem(s) {
  var next = SYSTEM_UPGRADES[s.systemLevel];
  return s.started && !s.over && !strategyPending(s) && !dormantMother(s) && !!next && s.dnaEarned >= next.points && s.purchasedEvolutions >= next.evolutions;
}

function upgradeSystem(s) {
  if (!canUpgradeSystem(s)) return false;
  s.systemLevel++;
  addNews(s, '瘟疫母体升至 ' + s.systemLevel + ' 级，开放了更多进化项目。');
  return true;
}

function motherStatus(s) {
  if (s.over && s.resultKind === 'dormant') return {health:s.motherAtEnd, source:'休眠'};
  if (s.over && !s.win) return {health:0, source:'失守'};
  var health = 100 - s.cure;
  var source = s.day < OPENING_OBSERVATION_DAYS ? '观察期' : (s.cureOn ? '解药进度' : '稳定');
  var deadline = s.openingPressureDeadline;
  if (deadline && deadline < OPENING_PRESSURE_END && s.day >= OPENING_OBSERVATION_DAYS) {
    var evolutionHealth = (deadline - s.day) / s.rules.openingDays * 100;
    if (evolutionHealth <= health) {
      health = evolutionHealth;
      source = '进化时限';
    }
  }
  if (s.startAlertState === 'active') {
    var rule = s.startRule;
    var alertHealth = (rule.alertDay + rule.alertDuration - s.day) / rule.alertDuration * 100;
    if (alertHealth <= health) {
      health = alertHealth;
      source = '设备警报';
    }
  }
  if (s.coreDamage > 0 && 100 - s.coreDamage <= health) {
    health = 100 - s.coreDamage;
    source = '核心损伤';
  }
  return {health:Math.max(0, Math.min(100, health)), source:source};
}

function motherHealth(s) {
  return motherStatus(s).health;
}

// 开局维持只取决于游戏天数和玩家实际购买的进化。
function refreshOpeningPressure(s) {
  s.openingPressureDeadline = Math.max(s.day, OPENING_OBSERVATION_DAYS) + s.rules.openingDays;
  s.openingPressureWarned = false;
}

function advanceOpeningPressure(s) {
  var deadline = s.openingPressureDeadline;
  if (s.over || !deadline) return;
  var needsUpgrade = deadline < OPENING_PRESSURE_END;
  if (needsUpgrade && s.day >= deadline) {
    endGame(s, false, '病原体未能及时进化，传播逐渐放缓。母体未能撑过自然环境压力，本局结束。', '开局失守');
    return;
  }
  if (s.day >= OPENING_PRESSURE_END) {
    s.openingPressureDeadline = null;
    addNews(s, '已完成开局维持，进入下一阶段。');
    return;
  }
  if (needsUpgrade && !s.openingPressureWarned && deadline - s.day <= OPENING_PRESSURE_WARNING) {
    s.openingPressureWarned = true;
    addNews(s, '开局维持即将到期。请消耗点数完成一项新进化，刷新倒计时。');
  }
}

function stats(s) {
  var m = s.mods, p = s.p;
  return {
    inf: p.inf + m.inf,
    sev: p.sev + m.sev,
    let: m.let > 0 ? p.let + m.let : 0,
    mut: Math.max(0.004, p.mut + m.mut)
  };
}

function ownedNode(s, id){ return !!s.owned[id]; }

function nodeCost(s, node) {
  return Math.max(1, Math.round(node.c * s.rules.costMul) - (s.nextUpgradeDiscount || 0));
}

function nodeSystemLevel(node) {
  return node.systemLevel || (node.req.length ? 2 : 1);
}

function nodeUnlocked(s, node) {
  return s.systemLevel >= nodeSystemLevel(node);
}

function curePace(s) {
  var latePressure = s.cure >= 45 ? (s.rules.latePressure || 1) : 1;
  var emergencyPressure = s.ctryCount >= GLOBAL_EMERGENCY_COUNTRIES ? 1 + GLOBAL_EMERGENCY_CURE_BONUS : 1;
  return s.rules.cureMul * latePressure * emergencyPressure * (1 + countryResponseSummary(s).bonus) * (s.storyResearchPace || 1);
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

function nextCountryResponse(s, c) {
  if (!c.everInf || c.responseLevel >= 3) return null;
  var nextLevel = c.responseLevel + 1;
  var days = nextLevel === 2
    ? (s.ctryCount >= WHO_RESPONSE_COUNTRIES ? 6 : 18)
    : (s.ctryCount >= GLOBAL_EMERGENCY_COUNTRIES ? 12 : 45);
  return {level:nextLevel, day:c.reportedAt + days};
}

function advanceCountryResponses(s) {
  if (!s.started || s.over) return;
  s.cs.forEach(function(c){
    if (!c.everInf) return;
    if (c.reportedAt === null || c.reportedAt === undefined) c.reportedAt = s.day;
    c.responseLevel = Math.max(1, c.responseLevel || 0);
    var next = nextCountryResponse(s, c);
    while (next && s.day >= next.day) {
      c.responseLevel = next.level;
      var level = c.responseLevel;
      once(s, 'country-response-' + level, function(){
        var effect = level === 2 ? '当地红色气泡的事件效果减少 60%。'
          : '当地红色气泡事件会被拦截。';
        reportResponse(s, c.n + '卫生部门', COUNTRY_RESPONSES[level].name + '已生效',
          effect + '各国应对等级还会累加解药研发压力。点击国家或查看「数据」可查看当前效果。');
      });
      next = nextCountryResponse(s, c);
    }
  });
}

function nodeLockReason(s, node, cost) {
  if (strategyPending(s)) return 'decision';
  if (dormantMother(s)) return 'dormant';
  if (motherEvolutionLock(s, node.cat)) return 'mother-response';
  if (!nodeUnlocked(s, node)) return 'tier';
  if (!s.started) return 'start';
  if (s.originType === 'animal' && !s.firstHumanCase
      && (node.cat === 'sym' || (node.cat === 'tra' && node.group !== '动物接触' && node.group !== '虫媒传播'))) return 'human-case';
  for (var i = 0; i < node.req.length; i++) {
    if (!ownedNode(s, node.req[i])) return 'prerequisite';
  }
  return s.dna < cost ? 'points' : '';
}

function canBuy(s, node) {
  return !s.over && !ownedNode(s, node.id) && !nodeLockReason(s, node, nodeCost(s, node));
}

function storyHospitalized(s) {
  // 游戏剧情读数，按本局当前病例分组，不参与进化或胜负计算。
  return Math.floor(Math.max(0, Math.round(s.inf)) / 20);
}

function observationCounts(s) {
  return [Math.round(s.inf), storyHospitalized(s), Math.round(s.dead)];
}

function evolutionEffectText(node, s) {
  if (s && s.purchasedEffects[node.id]) return s.purchasedEffects[node.id];
  var effects = [];
  if (node.inf) effects.push('传染 +' + node.inf);
  if (node.sev) effects.push('严重 +' + node.sev);
  if (node.let) effects.push('致死 +' + (node.let + (s && !s.mods.let && !ownedNode(s, node.id) ? s.p.let : 0)));
  return effects.join(' · ');
}

function closeEvolutionObservations(s) {
  s.evolutionObservations.forEach(function(observation){
    if (!observation.after && (s.over || s.day >= observation.start + EVOLUTION_OBSERVATION_DAYS)) {
      observation.after = observationCounts(s);
      observation.end = s.day;
      var change = observation.after[0] - observation.before[0];
      var deaths = observation.after[2] - observation.before[2];
      addNews(s, '「' + observation.name + '」观察记录已更新，期间当前感染'
        + (change >= 0 ? '增加 ' : '减少 ') + Math.abs(change).toLocaleString('zh-CN')
        + '，累计死亡增加 ' + deaths.toLocaleString('zh-CN') + '。');
    }
  });
  var completed = 0;
  s.evolutionObservations = s.evolutionObservations.filter(function(record){
    return !record.after || ++completed <= EVOLUTION_OBSERVATION_LIMIT;
  });
}

function buyNode(s, id) {
  var node = null;
  for (var i = 0; i < NODES.length; i++) if (NODES[i].id === id) node = NODES[i];
  if (!node || !canBuy(s, node)) return false;
  var effect = evolutionEffectText(node, s);
  s.dna -= nodeCost(s, node);
  s.nextUpgradeDiscount = 0;
  s.owned[node.id] = 1;
  s.purchasedEffects[node.id] = effect;
  s.purchasedEvolutions++;
  var m = s.mods;
  m.inf += node.inf || 0; m.sev += node.sev || 0; m.let += node.let || 0;
  m.cold += node.cold || 0; m.hot += node.hot || 0; m.arid += node.arid || 0;
  m.drug += node.drug || 0; m.harden += node.harden || 0; m.mut += node.mut || 0;
  m.air += node.air || 0; m.sea += node.sea || 0;
  if (node.dna) m.dna += node.dna;
  if (s.openingPressureDeadline && s.day < s.openingPressureDeadline && s.day < OPENING_PRESSURE_END) refreshOpeningPressure(s);
  var observe = node.cat === 'tra' || node.cat === 'sym';
  if (observe) {
    s.evolutionObservations.unshift({name:node.n, effect:effect, start:s.day, before:observationCounts(s)});
  }
  addNews(s, '「' + node.n + '」已生效。' + (observe ? effect + '。8 天后更新本局观察。' : ''));
  return true;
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
  // 限制单次游戏事件的病例增量，避免开局人数一步跳到后期规模。
  var limit = Math.max(3, Math.floor(s.inf * 0.1));
  var add = Math.max(0, Math.min(c.pop - c.dead - c.inf, amount, limit));
  c.inf += add;
  s.inf += add;
  return add;
}

function seedCountry(s, c, amount, source, mode) {
  if (source && !routeOpen(s, source, c, mode)) return 0;
  var add = addEventCases(s, c, Math.max(1, amount));
  if (!add) return 0;
  if (source) {
    s.routeEvents.push({from:source.i, to:c.i, mode:mode});
    if (s.routeEvents.length > 24) s.routeEvents.shift();
  }
  if (!c.everInf) {
    c.everInf = true;
    c.reportedAt = s.day;
    c.responseLevel = 1;
    s.ctryCount++;
    awardMapRewards(s);
    if (s.ctryCount === 2) {
      reportResponse(s, c.n + '卫生部门', '第二个国家发布病例通报', c.n + '已启动病例监测，当地红色气泡事件效果减少 25%。');
    }
    if (s.ctryCount > 4 && s.ctryCount % 12 === 0)
      addNews(s, '已有 ' + s.ctryCount + ' 个国家出现病例。');
  }
  return add;
}

function advanceInternationalResponse(s, caseShare) {
  if (!s.cureOn && (s.ctryCount >= WHO_RESPONSE_COUNTRIES || (s.ctryCount >= 4 && caseShare > 0.0004))) {
    s.cureOn = true;
    s.named = true;
    s.name = s.pendingName || '余晖';
    reportResponse(s, '世界卫生组织', '启动联合解药研发',
      '已有 ' + s.ctryCount + ' 个国家报告病例。病原体正式定名为「' + s.name + '」，联合研发计时开始。');
  }
  if (s.ctryCount >= GLOBAL_EMERGENCY_COUNTRIES) once(s, 'global-emergency', function(){
    var bonus = Math.round(GLOBAL_EMERGENCY_CURE_BONUS * 100) + '%';
    reportResponse(s, '世界卫生组织', '全球联合应急启动',
      '已有 ' + s.ctryCount + ' 个国家报告病例。联合应急阶段的解药研发速度增加 ' + bonus + '。');
  });
}

function tickSim(s, dt) {   // dt: 天
  if (!s.started || s.over || strategyPending(s) || dt <= 0) return;
  if (s.day < OPENING_OBSERVATION_DAYS) {
    var observationDays = Math.min(dt, OPENING_OBSERVATION_DAYS - s.day);
    s.day += observationDays;
    dt -= observationDays;
    if (s.day >= OPENING_OBSERVATION_DAYS) {
      if (s.originType === 'animal') introduceFirstCase(s);
      else addNews(s, '观察期结束，病例进程开始推进。');
    }
    if (dt <= 0) return;
  }
  s.day += dt;
  var st = stats(s), m = s.mods;
  var drugF = 1 - Math.min(1, m.drug) * 0.45;

  for (var ci = 0; ci < s.cs.length; ci++) {
    var c = s.cs[ci];
    if (c.inf <= 0) continue;
    var pop = c.pop;
    var alive = pop - c.dead;
    if (c.inf > alive) c.inf = alive;
    if (c.inf <= 0) continue;
    var cc = c.inf / pop;
    var cf = climateF(s, c);
    var hcf = 1 - c.hc * 0.45;
    var r = BAL.r0 * st.inf * Math.pow(1 - cc, 1.1) * cf * hcf * drugF;
    if (r > 0.85) r = 0.85;
    var newInf = c.inf * r * dt;
    if (newInf > alive - c.inf) newInf = alive - c.inf;
    if (newInf > 0) c.inf += newInf;
    if (st.let > 0.5) {
      var dd = c.inf * st.let * BAL.deathCoef * dt;
      if (dd > c.inf) dd = c.inf;
      c.inf -= dd; c.dead += dd;
    }
  }

  // ---------- 跨境传播 ----------
  var infList = [];
  for (var j = 0; j < s.cs.length; j++) if (s.cs[j].inf > 0) infList.push(s.cs[j]);
  var landF = 1 - (m.land || 0);
  for (var a = 0; a < infList.length; a++) {
    var src = infList[a];
    if (src.inf / src.pop < 0.02) continue;
    // 陆路
    for (var b = 0; b < src.nb.length; b++) {
      var dst = s.cs[src.nb[b]];
      if (dst.inf >= dst.pop * 0.9) continue;
      if (!routeOpen(s, src, dst, 'land')) continue;
      var pr = BAL.kLand * (st.inf / 20) * (src.inf / src.pop) * dt * landF;
      if (Math.random() < pr) seedCountry(s, dst, dst.pop * 0.000004 * (1 + st.inf / 30), src, 'land');
    }
  }
  // 空港 / 海港
  var airP = BAL.kAir * (st.inf / 20) * (1 + m.air) * dt;
  var seaP = BAL.kSea * (st.inf / 20) * (1 + m.sea) * dt;
  for (var q = 0; q < infList.length; q++) {
    var sc = infList[q];
    if (transportClosed(sc, 'air') && transportClosed(sc, 'sea')) continue;
    if (sc.air > 0 && !transportClosed(sc, 'air') && Math.random() < airP * sc.air * 0.5) {
      var dst1 = pickDest(s, sc, 'air');
      if (dst1) seedCountry(s, dst1, dst1.pop * 0.0000045, sc, 'air');
    }
    if (sc.sea > 0 && !transportClosed(sc, 'sea') && Math.random() < seaP * sc.sea * 0.5) {
      var dst2 = pickDest(s, sc, 'sea');
      if (dst2) seedCountry(s, dst2, dst2.pop * 0.000004, sc, 'sea');
    }
  }

  // ---------- 解药 ----------
  var sev = st.sev;
  s.inf = 0;
  s.dead = 0;
  var wealth = 0;
  for (var k2 = 0; k2 < s.cs.length; k2++) {
    var x = s.cs[k2];
    s.inf += x.inf;
    s.dead += x.dead;
    if (x.w) wealth += x.pop;
  }
  var worldInfFrac = s.inf / s.totalPop;
  var worldDeadFrac = s.dead / s.totalPop;
  var shareInf = (s.inf + s.dead) / s.totalPop;
  if (shareInf > s.peakShare) s.peakShare = shareInf;
  var avgWealth = wealth ? (wealth / s.totalPop) : 0.4;
  advanceCountryResponses(s);
  advanceInternationalResponse(s, worldInfFrac);
  if (s.cureOn) {
    var cr = BAL.cureBase * curePace(s) * (0.55 + avgWealth * 1.6)
           * (0.35 + Math.min(1.4, sev / 26))
           * (1 + worldDeadFrac * 1.6)
           * (0.65 + worldInfFrac * 1.3)
           * (1 - Math.min(0.7, m.drug * 0.45 + m.harden * 0.55))
           * (1 - s.cure / 160);
    s.cureRate = cr;
    s.cure += cr * dt;
    if (s.cure >= 100) {
      s.cure = 100;
      endGame(s, false, '联合解药研发达到 100%，防治方赢得本局。');
      return;
    }
  }

  // ---------- 政府反制 ----------
  var closedNow = 0;
  for (var g = 0; g < s.cs.length; g++) {
    var y = s.cs[g];
    if (y.inf / y.pop < 0.02) continue;
    if (!y.airC && sev > 12 && Math.random() < 0.0009 * (1 + y.hc) * (sev / 20)) {
      y.airC = true; s.closedCount++;
      if (s.closedCount < 6) addNews(s, y.n + '宣布关闭全部国际机场。');
      once(s, 'aircls', function(){ pushFlash(s, '路透社', y.n + '关闭全部国际机场', '该国已将机场封锁纳入本国应对措施。即使联合隔离解除，这项禁航仍会继续。'); });
    }
    if (!y.seaC && sev > 16 && Math.random() < 0.0008 * (1 + y.hc) * (sev / 20)) {
      y.seaC = true; s.closedCount++;
      once(s, 'seacls', function(){ pushFlash(s, '美联社', y.n + '封锁全部港口', '该国海上出入通道已关闭。即使联合隔离解除，本国港口封锁仍会继续。'); });
      if (s.closedCount < 10) addNews(s, y.n + '封锁港口，所有船只禁止靠岸。');
    }
    if (!y.landC && sev > 25 && Math.random() < 0.0006 * (sev / 30)) {
      y.landC = true; s.closedCount++;
    }
  }

  // ---------- 突变 ----------
  if (!dormantMother(s) && Math.random() < st.mut * dt) {
    var pool = [];
    for (var n = 0; n < NODES.length; n++) {
      var nd = NODES[n];
      if (nd.cat !== 'sym' || s.owned[nd.id] || !nodeUnlocked(s, nd)
          || (s.strategy && !GameStrategy.mutationAllowed(s.strategy, strategyContext(s), nd.cat))) continue;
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
  if (shareInf >= 0.01) once(s, 'share1', function(){ pushFlash(s, '英国广播公司', '全球累计感染达到 1%', '病例汇总已更新。受影响的国家陆续发布通报，国际应对进展可在「数据」页查看。'); });
  if (shareInf >= 0.10) once(s, 'share10', function(){ pushFlash(s, '路透社', '全球累计感染达到 10%', '本局已有 ' + s.ctryCount + ' 个国家报告病例。感染与死亡数据可分别在「数据」页查看。'); });
  if (shareInf >= 0.35) once(s, 'share35', function(){ pushFlash(s, '新华社', '全球累计感染达到 35%', '多地医疗团队持续报告本地病例，各国将汇总数据交给联合应对团队。'); });
  if (shareInf >= 0.60) once(s, 'share60', function(){ pushFlash(s, '美国有线电视新闻网', '全球累计感染达到 60%', '累计病例已过半。各国的最新状态可在地图上逐个查看。'); });
  if (shareInf >= 0.90) once(s, 'share90', function(){ pushFlash(s, '英国广播公司', '全球累计感染达到 90%', '本局已接近覆盖目标，解药研发的剩余进度仍可能决定胜负。'); });

  if (s.dead >= 1e6) once(s, 'd1', function(){ pushFlash(s, '世界卫生组织', '死亡人数突破百万', '各国开始大规模掩埋尸体，世卫组织将本事件定性为「史无前例的灾难」。'); });
  if (s.dead >= 1e8) once(s, 'd2', function(){ pushFlash(s, '半岛电视台', '死亡人数突破一亿', '医院停尸间已无处安放，多国宣布暂停一切公共活动与选举。'); });
  if (deadShare >= 0.20) once(s, 'd3', function(){ pushFlash(s, '美联社', '五分之一人类死亡', '社会秩序彻底瓦解，货币与法律失去意义，幸存者以部落形式群居。'); });

  if (s.cureOn) {
    if (s.cure >= 25) once(s, 'c25', function(){ pushFlash(s, '世界卫生组织', '解药研发完成 25%', '联合研究团队发布第一份进度报告，后续结果将随研发进度更新。'); });
    if (s.cure >= 50) once(s, 'c50', function(){ pushFlash(s, '路透社', '解药研发过半', '各地研究团队完成中期会商，并发布下一阶段安排。'); });
    if (s.cure >= 75) once(s, 'c75', function(){ pushFlash(s, '英国广播公司', '解药研发进入最后阶段', '联合研发进入收尾阶段。研发达到 100% 时，本局将结算。'); });
  }

  // 胜利
  if (shareInf >= 0.9995 && !dormantMother(s)) {
    endGame(s, true, '全球累计感染已达成本局目标。');
    return;
  }

  // ---------- 被动 DNA ----------
  if (!dormantMother(s)) creditDna(s, (0.012 + 0.03 * shareInf) * st.inf / 8 * dt * (1 + m.dna));
  if (s.strategy) {
    applyStrategyEffects(s, GameStrategy.advance(s.strategy, strategyContext(s)));
    checkStoryOutcome(s);
  }
}

function pickDest(s, src, mode) {
  // 目的国权重：人口 + 机场概率
  var total = 0, cand = [];
  for (var i = 0; i < s.cs.length; i++) {
    var c = s.cs[i];
    if (!routeOpen(s, src, c, mode)) continue;
    if (c.inf >= c.pop * 0.6) continue;
    var w = Math.pow(c.pop, 0.4) * (mode === 'air' ? (0.4 + c.air) : (0.5 + c.sea));
    if (mode === 'sea' && Math.abs(c.y) > 70) w *= 0.3;
    total += w; cand.push([c, w]);
  }
  if (!total) return null;
  var r = Math.random() * total;
  for (var k = 0; k < cand.length; k++) { r -= cand[k][1]; if (r <= 0) return cand[k][0]; }
  return cand[cand.length - 1][0];
}

function endGame(s, win, reason, resultTitle, resultKind) {
  if (s.over) return;
  s.motherAtEnd = motherHealth(s);
  s.resultKind = resultKind || (win ? 'win' : 'loss');
  s.over = true; s.win = win; s.reason = reason; s.speed = 0;
  s.resultTitle = resultTitle;
}

/* 点击气泡 */
function popBubble(s, b) {
  if (s.over || b.blocked || strategyPending(s) || dormantMother(s)) return false;
  if (b.t === 'dna') creditDna(s, b.v || 1);
  else {
    if (!s.firstHumanCase && s.originType === 'animal') return false;
    var c = s.cs[b.ci];
    var response = COUNTRY_RESPONSES[c.responseLevel || 0];
    if (response.eventMultiplier === 0) {
      b.blocked = true;
      s.blockedEvents++;
      return false;
    }
    var eventSize = Math.min(c.pop * 0.004, Math.ceil(c.inf * 0.08));
    var eventLimit = Math.max(3, Math.floor(s.inf * 0.1));
    var available = Math.max(0, c.pop - c.dead - c.inf);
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
  var strategyUI = window.GameStrategyUI ? window.GameStrategyUI.create({onChoose:function(optionId){
    if (!chooseStrategy(S, optionId)) return;
    if (audio) audio.play('news');
    lastT = 0;
    updateHud(); renderNodes(); render();
  }}) : null;

  function renderStrategy(){
    if (S.storyClearBubbles) {
      S.bubbles.forEach(function(b){ b.el.remove(); });
      S.bubbles = []; S.storyClearBubbles = false;
    }
    var feedback = document.getElementById('bubbleFeedback');
    var feedbackMode = S.over ? 'ended' : dormantMother(S) ? 'dormant' : 'active';
    if (feedback.dataset.mode !== feedbackMode) {
      clearTimeout(spawnBubble.feedbackTimer);
      feedback.dataset.mode = feedbackMode;
      feedback.textContent = currentBubbleLegend();
    }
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
    { name:'过热演练', points:3, alertDay:24, alertDuration:18, alertCost:4 }
  ];
  var startRuleOffset = 0;
  var openingPressure = document.getElementById('openingPressure');
  var openingPressureTitle = document.getElementById('openingPressureTitle');
  var openingPressureDays = document.getElementById('openingPressureDays');
  var openingPressureHint = document.getElementById('openingPressureHint');
  var systemProgress = document.getElementById('systemProgress');
  var systemLevel = document.getElementById('systemLevel');
  var systemProgressText = document.getElementById('systemProgressText');
  var systemEvolutionProgress = document.getElementById('systemEvolutionProgress');
  var systemUpgrade = document.getElementById('systemUpgrade');
  var motherMeter = document.getElementById('motherHealth');
  var motherHealthValue = document.getElementById('motherHealthValue');
  var motherHealthSource = document.getElementById('motherHealthSource');
  var motherHealthFill = document.getElementById('motherHealthFill');
  var startAlert = document.getElementById('startAlert');
  var startAlertText = document.getElementById('startAlertText');
  var startAlertResolve = document.getElementById('startAlertResolve');
  var soundToggle = document.getElementById('soundToggle');
  var soundPreference = 'plague-inc-sound-muted';
  if (audio && soundToggle && (window.AudioContext || window.webkitAudioContext)) {
    try { audio.setMuted(localStorage.getItem(soundPreference) === 'true'); } catch (e) {}
    audio.setMusic(true);
    updateSoundToggle();
    soundToggle.hidden = false;

    document.getElementById('app').addEventListener('click', function(event){
      if (event.isTrusted && !audio.isMuted() && !soundToggle.contains(event.target)) audio.unlock();
    }, true);
    soundToggle.addEventListener('click', function(){
      var muted = !audio.isMuted();
      audio.setMuted(muted);
      if (!muted) audio.unlock();
      try { localStorage.setItem(soundPreference, String(muted)); } catch (e) {}
      updateSoundToggle();
    });
  }

  function updateSoundToggle(){
    var enabled = !audio.isMuted();
    soundToggle.setAttribute('aria-pressed', String(enabled));
    soundToggle.querySelector('span').textContent = enabled ? '开' : '关';
  }

  function startRuleFor(idx){
    return S.diff === 'normal' ? START_RULES[(idx + startRuleOffset) % START_RULES.length] : null;
  }

  function startRuleHint(rule){
    if (rule.goldTarget) return '开局少 ' + Math.abs(rule.points) + ' 点，收满 ' + rule.goldTarget + ' 个金泡奖 ' + rule.goldReward + ' 点';
    if (rule.discount) return '首次进化最多省 ' + rule.discount + ' 点';
    if (rule.alertDay) return '开局 +' + rule.points + ' 点，第 ' + rule.alertDay + ' 天警报，限期花 ' + rule.alertCost + ' 点，逾期判负';
    return '开局额外获得 ' + rule.points + ' 点';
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

  function advanceStartAlert(){
    var rule = S.startRule;
    if (!rule || !rule.alertDay || S.over || S.startAlertState === 'resolved') return;
    if (S.day >= rule.alertDay + rule.alertDuration) {
      S.startAlertState = 'failed';
      endGame(S, false, '设备过热警报逾期，演练失败。', '应对失败');
    } else if (!S.startAlertState && S.day >= rule.alertDay) {
      S.startAlertState = 'active';
      addNews(S, '设备过热警报。限期投入 ' + rule.alertCost + ' 点处理，逾期判负。');
    } else if (!S.startAlertState && S.day >= rule.alertDay - 5) {
      once(S, 'equipment-warning', function(){
        addNews(S, '第 ' + rule.alertDay + ' 天有设备警报，请预留 ' + rule.alertCost + ' 点。');
      });
    }
  }

  function renderStartAlert(){
    if (!startAlert) return;
    var active = !S.over && S.startAlertState === 'active';
    startAlert.hidden = !active;
    if (!active) return;
    var rule = S.startRule;
    var daysLeft = Math.ceil(rule.alertDay + rule.alertDuration - S.day);
    var missing = Math.max(0, rule.alertCost - Math.floor(S.dna));
    startAlertText.textContent = '剩 ' + daysLeft + ' 天 · 逾期判负';
    startAlertResolve.textContent = missing ? '还缺 ' + missing + ' 点' : '投入 ' + rule.alertCost + ' 点';
    startAlertResolve.disabled = missing > 0;
  }

  function renderOpeningPressure(){
    if (!openingPressure) return;
    var deadline = S.openingPressureDeadline;
    var observing = S.started && S.day < OPENING_OBSERVATION_DAYS;
    openingPressure.hidden = (!deadline && !observing) || S.over;
    if (openingPressure.hidden) return;
    var needsUpgrade = !observing && deadline < OPENING_PRESSURE_END;
    var daysLeft = Math.ceil((observing ? OPENING_OBSERVATION_DAYS : Math.min(deadline, OPENING_PRESSURE_END)) - S.day);
    var animalIntro = S.originType === 'animal' && !S.firstHumanCase;
    if (openingPressureTitle) openingPressureTitle.textContent = observing ? (animalIntro ? '动物调查' : '观察期') : (needsUpgrade ? '进化时限' : '开局达标');
    openingPressureDays.textContent = daysLeft;
    openingPressureHint.textContent = observing ? (animalIntro ? '暂无人类病例，可收集金色 DNA 气泡' : '病例暂时保持在首例，可收集金色气泡') : (needsUpgrade ? '消耗点数进化可续时' : '时限已达标，可继续游玩');
    openingPressure.classList.toggle('is-secured', !observing && !needsUpgrade);
    openingPressure.classList.toggle('is-urgent', needsUpgrade && daysLeft <= OPENING_PRESSURE_WARNING);
  }

  function renderSystemProgress(){
    if (!systemProgress) return;
    systemProgress.hidden = S.over;
    if (systemProgress.hidden) return;
    var next = SYSTEM_UPGRADES[S.systemLevel];
    var earned = Math.floor(S.dnaEarned);
    var pointsShown = next ? Math.min(earned, next.points) : earned;
    var fill = next ? pointsShown / next.points * 100 : 100;
    systemLevel.textContent = S.systemLevel;
    systemProgressText.textContent = next ? pointsShown + '/' + next.points : '已满级';
    systemUpgrade.style.setProperty('--system-fill', fill + '%');
    var ready = canUpgradeSystem(S);
    systemUpgrade.disabled = !ready;
    if (systemEvolutionProgress) {
      systemEvolutionProgress.hidden = !next || ready;
      if (next) systemEvolutionProgress.textContent = Math.min(S.purchasedEvolutions, next.evolutions) + '/' + next.evolutions + '项';
    }
    var description = next ? '升级需累计获得 ' + next.points + ' 点并完成 ' + next.evolutions + ' 项主动进化，已获得 ' + earned + ' 点，已完成 ' + S.purchasedEvolutions + ' 项' : '已满级';
    if (ready) description += '，可升级母体';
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
    motherMeter.title = '母体生命 ' + health + '% · ' + status.source + ' · 核心损伤 ' + S.coreDamage + '%'
      + (S.strategy ? ' · 外壳剩余 ' + S.strategy.shieldCharges + ' 层' : '');
    motherMeter.classList.toggle('is-critical', critical);
    motherHealthValue.textContent = health + '%';
    if (motherHealthSource) {
      var labels = {'观察期':'观察', '进化时限':'时限', '设备警报':'警报', '解药进度':'解药', '核心损伤':'核心', '休眠':'休眠'};
      var label = labels[status.source];
      motherHealthSource.hidden = !label;
      motherHealthSource.textContent = label || '';
    }
    if (motherHealthFill) motherHealthFill.style.width = health + '%';
  }

  if (systemUpgrade) systemUpgrade.addEventListener('click', function(){
    if (!upgradeSystem(S)) return;
    if (audio) audio.play('evolve');
    updateHud(); renderNodes();
  });

  if (startAlertResolve) startAlertResolve.addEventListener('click', function(){
    var rule = S.startRule;
    if (S.over || strategyPending(S) || S.startAlertState !== 'active' || S.dna < rule.alertCost) return;
    S.dna -= rule.alertCost;
    S.startAlertState = 'resolved';
    addNews(S, '设备恢复运行，过热警报解除。');
    updateHud(); renderNodes();
  });

  function helpOpen(){
    return !!(guide && guide.isHelpOpen && guide.isHelpOpen());
  }

  function gameClockPaused(){
    return S.speed <= 0 || helpOpen() || strategyPending(S) || document.hidden;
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

  function addMapEffect(kind, fromId, toId){
    if (!mapEffects || !S.started || S.over || dormantMother(S)) return;
    var mode = kind === 'water' ? 'sea' : kind;
    var source = S.cs[fromId], destination = S.cs[toId];
    if (!source || !destination) {
      source = S.cs.find(function(c){ return c.inf > 0 && !transportClosed(c, mode)
        && S.cs.some(function(other){ return routeOpen(S, c, other, mode); }); });
      if (!source) return;
      destination = S.cs.find(function(c){ return routeOpen(S, source, c, mode); });
    }
    if (!routeOpen(S, source, destination, mode)) return;
    mapEffects.add(kind, source.i, destination.i, mapEffectsTime);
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

  /* ------- 气泡 ------- */
  var bubbleLegend = '金色◆ 收集 DNA　红色☣ 增加感染';
  function currentBubbleLegend(){
    return S.over ? '' : dormantMother(S) ? '核心休眠中 · 进化与气泡拾取已暂停' : bubbleLegend;
  }
  var bubblesEl = document.getElementById('bubbles');
  var bubbleRadius = 28;
  var bubbleTimer = 0, bubbleClock = 0, lastT = 0;
  document.addEventListener('visibilitychange', function(){ lastT = 0; });

  function positionBubble(bubble){
    var country = S.cs[bubble.ci];
    var point = project(country.x, country.y);
    bubble.el.style.left = Math.max(bubbleRadius, Math.min(W - bubbleRadius, point[0] + bubble.dx)) + 'px';
    bubble.el.style.top = Math.max(bubbleRadius, Math.min(H - bubbleRadius, point[1] + bubble.dy)) + 'px';
  }

  function spawnBubble(){
    if (dormantMother(S)) return;
    var cands = [];
    S.cs.forEach(function(c){ if (c.inf > 0) cands.push(c); });
    if (!cands.length && S.started && S.originType === 'animal' && !S.firstHumanCase) cands.push(S.cs[S.motherCountry]);
    if (!cands.length) return;
    var c = cands[Math.floor(Math.pow(Math.random(), 1.6) * cands.length)];
    var t = S.day < OPENING_OBSERVATION_DAYS || Math.random() < 0.72 ? 'dna' : 'bio';
    if (t === 'bio' && c.responseLevel === 3) {
      popBubble(S, {t:'bio', ci:c.i});
      return;
    }
    var el = document.createElement('button');
    el.type = 'button';
    el.className = 'bub ' + (t === 'dna' ? 'd' : 'b');
    var b = {
      el: el, t: t, ci: c.i, dx: (Math.random() - 0.5) * 22, dy: (Math.random() - 0.5) * 16,
      v: (t === 'dna' ? (Math.random() < 0.25 ? 2 : 1) : 0), born: bubbleClock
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
      el.setAttribute('aria-label', '收集 ' + b.v + ' 点基因点数');
      el.title = '收集 DNA +' + b.v + ' · 用于进化';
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
      if (S.over || helpOpen() || strategyPending(S) || dormantMother(S)) return;
      var before = Math.round(S.cs[b.ci].inf);
      var applied = popBubble(S, b);
      el.remove(); S.bubbles.splice(S.bubbles.indexOf(b),1);
      if (t === 'dna') {
        collectForStartRule();
        pulseDna();
        if (guide) guide.setStage('upgrade');
        if (challenge) challenge.bubble(S.day, Math.floor(S.dna));
      }
      updateHud();
      if (t === 'dna') renderNodes();
      var feedback = document.getElementById('bubbleFeedback');
      if (feedback) {
        clearTimeout(showCountry.t);
        cinfo.style.display = 'none'; showInfo = -1; feedback.hidden = false;
        var change = Math.max(0, Math.round(S.cs[b.ci].inf) - before);
        feedback.textContent = t === 'dna' ? 'DNA +' + b.v + ' · 可用于进化'
          : !applied ? '传播事件已被当地应对拦截'
          : S.cs[b.ci].n + (change ? ' · 当地感染 +' + fmt2(change) : ' · 事件效果较弱，病例读数暂未变化');
        clearTimeout(spawnBubble.feedbackTimer);
        spawnBubble.feedbackTimer = setTimeout(function(){ feedback.textContent = currentBubbleLegend(); }, 5000);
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
    b.el.classList.add('responding');
    var reduction = Math.round((1 - COUNTRY_RESPONSES[c.responseLevel].eventMultiplier) * 100);
    if (c.responseLevel === 3) {
      popBubble(S, b);
      b.blockedAt = bubbleClock;
      b.el.disabled = true;
      b.el.classList.add('blocked');
      b.el.querySelector('.bubble-event').textContent = '🛡';
    }
    b.el.querySelector('.bubble-response').textContent = b.blocked ? '已拦截' : '−' + reduction + '%';
    var description = c.n + ' · 传播事件，增加当地少量感染，不增加 DNA · ' + COUNTRY_RESPONSES[c.responseLevel].name + ' · '
      + (b.blocked ? '红色气泡事件已被拦截' : '红色气泡事件效果减少 ' + reduction + '%');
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
      if (strategyPending(S)) updateHud();
      advanceStartAlert();
      advanceOpeningPressure(S);
      closeEvolutionObservations(S);
      if (!S.over && !strategyPending(S)) {
        S.routeEvents.splice(0).forEach(function(route){
          addMapEffect(route.mode === 'sea' ? 'water' : route.mode, route.from, route.to);
        });
        if (S.lastSymptom !== previousSymptom) playSymptom(S.lastSymptom);
        for (var i = S.bubbles.length - 1; i >= 0; i--){
          var bubble = S.bubbles[i];
          renderBubbleResponse(bubble);
          if ((bubble.blocked && bubbleClock - bubble.blockedAt > 600) || bubbleClock - bubble.born > 6500) {
            bubble.el.remove(); S.bubbles.splice(i,1);
          }
        }
        bubbleTimer += playedDays;
        if (bubbleTimer >= BAL.bubbleDays){
          bubbleTimer -= BAL.bubbleDays;
          if (S.bubbles.length < 6) spawnBubble();
        }
      }
    }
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
  var newsTxt = document.getElementById('newsTxt'), grid = document.getElementById('grid');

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
    var current = observationCounts(S);
    var entries = S.evolutionObservations.map(function(record){
      var end = record.end ?? S.day;
      var elapsed = end >= record.start + EVOLUTION_OBSERVATION_DAYS
        ? EVOLUTION_OBSERVATION_DAYS : Math.floor(end - record.start);
      return {name:record.name, effect:record.effect, day:Math.floor(record.start), elapsed:elapsed, ended:!!record.after,
              before:record.before, after:record.after || current};
    });
    var signature = JSON.stringify(entries);
    if (signature === observationSignature) return;
    observationSignature = signature;
    var names = ['当前感染', '剧情住院', '已死亡'];
    observationList.replaceChildren(...entries.map(function(entry){
      var card = document.createElement('article');
      card.className = 'upgrade-observation';
      var title = document.createElement('h3');
      title.textContent = entry.name;
      var time = document.createElement('p');
      time.className = 'observation-time';
      time.textContent = '第 ' + entry.day + ' 天购买 · ' + (entry.ended ? '已记录 ' : '已观察 ') + entry.elapsed + '/' + EVOLUTION_OBSERVATION_DAYS + ' 天';
      card.append(title, time);
      if (entry.effect) {
        var effect = document.createElement('p');
        effect.className = 'observation-time';
        effect.textContent = '购买时属性变化：' + entry.effect;
        card.append(effect);
      }
      names.forEach(function(name, index){
        var before = entry.before[index], after = entry.after[index], change = after - before;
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
    var share = S.totalPop ? (S.inf + S.dead) / S.totalPop : 0;
    var scale = share >= 0.99 ? 100 : 10;
    return (Math.floor(share * 100 * scale) / scale).toFixed(scale === 100 ? 2 : 1) + '%';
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
    wDead.textContent = fmt2(S.dead);
    wCtry.textContent = S.ctryCount + '/' + MAPDATA.countries.length;
    wPop.textContent = '世界 ' + (S.totalPop/1e8).toFixed(1) + ' 亿';
    var mi = document.getElementById('mapInf');
    if (mi) mi.textContent = cumulativeReadout();
    if (showInfo >= 0) renderCountry(showInfo);
    if (cat === 'data') fillData();
    cureBar.style.width = S.cure + '%';
    curePct.textContent = cureReadout();
    if (S.newsDirty && S.news[0]) { newsTxt.textContent = S.news[0]; S.newsDirty = false; }
    renderSystemProgress();
    renderMotherHealth();
    renderOpeningPressure();
    renderStartAlert();
    renderResponsePressure();
    renderStrategy();
  }

  function renderResponsePressure(){
    var panel = document.getElementById('responsePressure');
    panel.hidden = !S.started || !S.ctryCount || S.over;
    if (panel.hidden) return;
    var response = countryResponseSummary(S);
    var active = response.counts[2] + response.counts[3];
    document.getElementById('responsePressureValue').textContent = active
      ? '协同 ' + response.counts[2] + ' · 应急 ' + response.counts[3] + ' · 研发 +' + (response.bonus * 100).toFixed(1) + '%'
      : '监测 ' + response.counts[1] + ' 国 · 红泡效果 −25%';
    panel.title = '各国应对贡献的额外研发加成 ' + (response.bonus * 100).toFixed(2)
      + '%' + (S.cureOn ? '，正在生效' : '，联合研发启动后生效')
      + '；本局已拦截 ' + S.blockedEvents + ' 次红色气泡事件。点击地图国家查看当地措施。';
  }

  /* ------- 进化面板 ------- */
  var cat = 'tra';
  var tabs = document.querySelectorAll('.tabs button');
  for (var i = 0; i < tabs.length; i++){
    tabs[i].setAttribute('aria-pressed', String(tabs[i].dataset.cat === cat));
    tabs[i].addEventListener('click', function(){
      if (cat !== this.dataset.cat) grid.scrollTop = 0;
      cat = this.dataset.cat;
      for (var k = 0; k < tabs.length; k++) {
        var selected = tabs[k] === this;
        tabs[k].classList.toggle('on', selected);
        tabs[k].setAttribute('aria-pressed', String(selected));
      }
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
    var responseLocks = ['tra', 'sym', 'abi'].map(function(category){ return motherEvolutionLock(S, category); }).join('|');
    var statusSig = S.started + '|' + S.firstHumanCase + '|' + S.over + '|' + S.diff + '|' + Math.floor(S.dna) + '|' + Object.keys(S.owned).length + '|' + S.nextUpgradeDiscount + '|' + S.systemLevel + '|' + strategyPending(S) + '|' + dormantMother(S) + '|' + responseLocks;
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
      var n = NODES[i]; if (n.cat !== cat) continue;
      var group = n.group || '其他进化';
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group).push(n);
    }
    var responseNote = dormantMother(S) ? '核心休眠中：进化、突变和气泡暂停，人类研发与清剿仍在继续。' : motherEvolutionLock(S, cat);
    var html = responseNote ? '<p class="observation-note">' + responseNote + '</p>' : '';
    var groupNumber = 0;
    groups.forEach(function(nodes, title){
      var titleId = 'upgrade-group-' + cat + '-' + groupNumber++;
      html += '<section class="upgrade-group" aria-labelledby="'+titleId+'">'
           + '<h3 class="upgrade-group-title" id="'+titleId+'">'+title+'</h3>'
           + '<div class="upgrade-group-cards">';
      nodes.forEach(function(n){
        var owned = ownedNode(S, n.id);
        var replaySound = owned && n.id === 'cou' && !S.over;
        var cost = nodeCost(S, n);
        var lock = owned ? '' : nodeLockReason(S, n, cost);
        var available = !owned && !lock;
        var cls = owned ? 'own' : (available ? 'can' : 'lock');
        if (lock === 'tier') cls += ' tier-lock';
        var state = owned ? '已升级' : (available ? '可升级' : '待解锁');
        var icon = owned ? '✓' : (available ? '↑' : '🔒');
        var reason = '';
        var explanation = '';
        if (lock === 'decision') {
          reason = '先完成决策';
          explanation = '选择母体的应对方式后可继续';
        } else if (lock === 'dormant') {
          reason = '核心休眠中';
          explanation = '休眠期间停止进化；清剿后可选择苏醒应战';
        } else if (lock === 'mother-response') {
          reason = '母体应对中';
          explanation = motherEvolutionLock(S, n.cat);
        } else if (lock === 'tier') {
          var level = nodeSystemLevel(n);
          reason = '需母体' + level + '级';
          explanation = '需要瘟疫母体 ' + level + ' 级';
        } else if (lock === 'start') {
          reason = '先确认开局';
          explanation = '确认起始国家后可进化';
        } else if (lock === 'human-case') {
          reason = '首例后开放';
          explanation = '动物异常调查结束、出现首例人类病例后开放';
        } else if (lock === 'prerequisite') {
          reason = '需前置';
          var pending = n.req.filter(function(id){ return !ownedNode(S, id); });
          var names = pending.map(function(id){
            var required = NODES.find(function(node){ return node.id === id; });
            return required ? required.n : id;
          });
          explanation = '需要先完成前置进化「' + names.join('」、「') + '」';
        } else if (lock === 'points') {
          var missing = cost - Math.floor(S.dna);
          reason = '缺' + missing + '点';
          explanation = '还缺 ' + missing + ' 点基因点数';
        }
        if (replaySound) explanation = '播放咳嗽音效';
        var effect = evolutionEffectText(n, S);
        var label = n.n + '，' + state + (effect ? '，' + effect : '') + (explanation ? '，' + explanation : '') + (owned ? '' : '，需要 ' + cost + ' 点');
        html += '<button type="button" class="node '+cls+'" data-id="'+n.id+'"'
             + ' aria-label="'+label+'" aria-disabled="'+!(available || replaySound)+'"'
             + (explanation ? ' title="'+explanation+'"' : '') + '>'
             + '<span class="node-meta"><span class="node-state"><span class="node-status-icon" aria-hidden="true">'
             + icon + '</span>' + (owned ? '' : state) + '</span>'
             + (replaySound ? '<span class="node-replay" aria-hidden="true">🔊</span>'
                : owned ? '' : '<span class="cost">'+cost+'</span>') + '</span>'
             + '<span class="ic" aria-hidden="true">'+n.ic+'</span><span class="nm">'+n.n+'</span>'
             + (effect ? '<span class="node-effect">'+effect+'</span>' : '')
             + (reason ? '<span class="node-lock-reason">'+reason+'</span>' : '') + '</button>';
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
        if (id === 'cou' && ownedNode(S, id)) {
          playSymptom(id, true);
          return;
        }
        var trackChallenge = challenge && S.started;
        if (trackChallenge) challenge.update(S.day, Math.floor(S.dna));
        if (buyNode(S, id)) {
          if (cat === 'sym') playSymptom(id, true);
          else if (audio) audio.play('evolve');
          if (cat === 'tra') addMapEffect(id.indexOf('air') === 0 ? 'air' : (id.indexOf('wat') === 0 ? 'water' : 'land'));
          lastAircraftFrame = null;
          if (guide && S.started) guide.setStage('done');
          if (trackChallenge) challenge.purchase(cat, S.day, Math.floor(S.dna));
          this.classList.remove('can');
          renderNodes(); updateHud();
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
    var st = stats(S);
    document.getElementById('dPatho').textContent = (S.named ? S.name + ' · ' + S.p.name : '待定性') + ' · ' + S.rules.name;
    document.getElementById('dDay').textContent = Math.floor(S.day);
    document.getElementById('dStoryStage').textContent = !S.started ? '等待开局'
      : !S.firstHumanCase ? '动物异常调查 · 暂无人类病例'
      : S.ctryCount < 2 ? '首例人类病例' : '多地病例通报';
    var startRuleRow = document.getElementById('dStartRuleRow');
    if (startRuleRow) {
      var rule = S.startRule;
      startRuleRow.hidden = !rule;
      if (rule) {
        var status = startRuleHint(rule);
        if (rule.goldTarget) status = S.startGold === rule.goldTarget ? '已领取 ' + rule.goldReward + ' 点'
          : '金泡 ' + S.startGold + ' / ' + rule.goldTarget + '，集齐奖励 ' + rule.goldReward + ' 点';
        if (rule.discount) status = S.nextUpgradeDiscount ? '折扣待使用' : '折扣已使用';
        if (S.startAlertState === 'active') status = '等待处理设备警报';
        if (S.startAlertState === 'resolved') status = '设备已恢复';
        document.getElementById('dStartRule').textContent = rule.name + ' · ' + status;
      }
    }
    document.getElementById('dInf').textContent = fmt2(S.inf);
    var hospitalData = document.getElementById('dHospital');
    if (hospitalData) hospitalData.textContent = fmt2(storyHospitalized(S));
    document.getElementById('dDead').textContent = fmt2(S.dead);
    document.getElementById('dCtry').textContent = S.ctryCount + ' / ' + MAPDATA.countries.length;
    document.getElementById('dResponse').textContent = S.ctryCount >= GLOBAL_EMERGENCY_COUNTRIES
      ? '联合应急 · 解药研发提速 ' + Math.round(GLOBAL_EMERGENCY_CURE_BONUS * 100) + '%'
      : S.cureOn ? '世卫协调 · 联合研发'
      : S.ctryCount >= 2 ? '多国已发布病例通报'
      : S.firstHumanCase ? '起始国已发布病例通报' : S.started ? '尚无人类病例通报' : '尚未开始';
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
      '传染性 ' + Math.round(st.inf) + ' · 严重性 ' + Math.round(st.sev) + ' · 致死性 ' + Math.round(st.let)
      + ' · 已进化 ' + Object.keys(S.owned).length + ' / ' + NODES.length;
    renderEvolutionObservations();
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
    clearTimeout(tickFlash.t);
    tickFlash.t = setTimeout(function(){ flashEl.style.display = 'none'; flashBusy = false; }, 6500);
  }
  flashEl.addEventListener('click', function(){
    flashEl.style.display = 'none'; flashBusy = false; clearTimeout(tickFlash.t);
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
    document.getElementById('bubbleFeedback').textContent = bubbleLegend;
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

  canvas.addEventListener('click', function(e){
    var rect = canvas.getBoundingClientRect();
    var px = (e.clientX - rect.left) * W / rect.width;
    var py = (e.clientY - rect.top) * H / rect.height;
    var idx = hitTest(px, py);
    if (idx < 0) return;
    if (!S.started && S.phase === 'pick'){
      pendingStart = picked = idx;
      startConfirmCountry.textContent = S.cs[idx].n;
      if (startRulePreview) {
        var rule = startRuleFor(idx);
        startRulePreview.hidden = false;
        startRulePreview.textContent = (S.originType === 'animal' ? '动物异常调查 · 前 6 天暂无人类病例' : '人类首例开局 · 从 1 例开始')
          + (rule ? '；' + rule.name + ' · ' + startRuleHint(rule) : '');
      }
      render();
      if (!startConfirm.open) startConfirm.show();
      return;
    }
    picked = idx; showInfo = idx; render(); showCountry(idx);
  });

  var cinfo = document.getElementById('cinfo');
  function renderCountry(idx){
    var c = S.cs[idx];
    var response = COUNTRY_RESPONSES[c.responseLevel || 0];
    var nextResponse = nextCountryResponse(S, c);
    var responseEffect = c.responseLevel === 3 ? '红泡事件已拦截'
      : '红泡事件效果 −' + Math.round((1 - response.eventMultiplier) * 100) + '%';
    var clName = {cold:'寒冷', hot:'炎热', arid:'干旱', temp:'温带'}[c.cl] || '温带';
    cinfo.innerHTML = '<h4>'+c.n+'</h4><div class="g">'
      + '<span><em>人口</em> <b>'+fmt2(c.pop)+'</b></span>'
      + '<span><em>感染</em> <b>'+fmt2(c.inf)+'</b></span>'
      + (c.everInf ? '<span><em>病例通报</em> <b>已发布</b></span>' : '')
      + '<span><em>死亡</em> <b>'+fmt2(c.dead)+'</b></span>'
      + '<span><em>气候</em> <b>'+clName+'</b></span>'
      + '<span><em>医疗</em> <b>'+(c.hc*100).toFixed(0)+'</b></span>'
      + '<span><em>机场</em> <b>'+c.air+'</b> · <em>港口</em> <b>'+c.sea+'</b></span>'
      + (transportClosed(c, 'air')?'<span style="color:#ff9a7a"><em>机场</em> <b>已关闭</b></span>':'')
      + (transportClosed(c, 'sea')?'<span style="color:#ff9a7a"><em>港口</em> <b>已封锁</b></span>':'')
      + (transportClosed(c, 'land')?'<span style="color:#ff9a7a"><em>陆路</em> <b>已封闭</b></span>':'')
      + (c.storyClosure?'<span><em>人类措施</em> <b>联合隔离生效</b></span>':'')
      + (c.everInf ? '<span><em>当前措施</em> <b>' + response.name + '</b></span>'
        + '<span>' + responseEffect + '</span>'
        + (nextResponse ? '<span><em>下一阶段</em> <b>' + COUNTRY_RESPONSES[nextResponse.level].name
          + ' · ' + Math.max(0, Math.ceil(nextResponse.day - S.day)) + ' 天后</b></span>' : '') : '')
      + '</div>';
  }

  function showCountry(idx){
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
  var chosen = null;
  var order = ['bacteria','virus','fungus','parasite'];
  cardsEl.innerHTML = order.map(function(k){
    var p = PATHOGENS[k];
    return '<button type="button" class="card" aria-pressed="false" data-k="'+k+'"><span class="ci">'+p.ic+'</span><span class="cm">'
      + '<b>'+p.name+'</b><span>传染 '+p.inf+' · 严重 '+p.sev+' · 致死潜力 '+p.let+' · 突变 '+(p.mut*100).toFixed(0)+'%</span>'
      + '<span>'+p.desc+'</span></span></button>';
  }).join('');
  var cards = cardsEl.querySelectorAll('.card');
  for (var c2 = 0; c2 < cards.length; c2++){
    cards[c2].addEventListener('click', function(){
      chosen = this.dataset.k;
      for (var k = 0; k < cards.length; k++) {
        var selected = cards[k] === this;
        cards[k].classList.toggle('on', selected);
        cards[k].setAttribute('aria-pressed', String(selected));
      }
      pickBtn.disabled = false;
    });
  }
  var diffSel = 'normal';
  var diffNote = document.getElementById('diffNote');
  var diffBtns = document.querySelectorAll('#diffRow button');

  function updateDifficulty(){
    for (var k = 0; k < diffBtns.length; k++) {
      var selected = diffBtns[k].dataset.d === diffSel;
      diffBtns[k].classList.toggle('on', selected);
      diffBtns[k].setAttribute('aria-pressed', String(selected));
    }
    diffNote.textContent = DIFFICULTIES[diffSel].note;
  }

  for (var d1 = 0; d1 < diffBtns.length; d1++){
    diffBtns[d1].addEventListener('click', function(){
      diffSel = this.dataset.d;
      updateDifficulty();
    });
  }
  updateDifficulty();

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
    if (!chosen) return;
    S = newGame(chosen, undefined, diffSel);
    S.originType = Math.random() < 1 / 3 ? 'animal' : 'human';
    bubbleClock = 0;
    bubbleTimer = 0;
    if (mapEffects) mapEffects.clear();
    effectsVisible = false;
    mapEffectsTime = 0;
    if (pathogenName) S.pendingName = pathogenName.value.trim().slice(0, 12);
    if (S.diff === 'normal') startRuleOffset = Math.floor(Math.random() * START_RULES.length);
    S.phase = 'pick';
    document.getElementById('dn').textContent = S.name;
    document.getElementById('startScreen').style.display = 'none';
    newsTxt.textContent = '点击地图选择起始国家，再确认开局。';
    if (guide) guide.setStage('pick');
    resize();
    renderNodes(); updateHud(); render();
  });

  document.getElementById('btnAgain').addEventListener('click', function(){
    location.reload();
  });

  /* ------- 结束 ------- */
  var lastOver = false;
  function checkEnd(){
    if (S.over && !lastOver){
      lastOver = true;
      closeEvolutionObservations(S);
      if (audio) {
        audio.setMusic(false);
        audio.play(S.resultKind === 'dormant' ? 'news' : (S.win ? 'win' : 'lose'));
      }
      var tEl = document.getElementById('endTitle');
      tEl.textContent = S.resultTitle || (S.win ? '全球蔓延' : '解药完成');
      tEl.className = S.resultKind === 'dormant' ? 'dormant' : (S.win ? 'win' : '');
      document.getElementById('endSub').textContent = S.resultKind === 'dormant' ? '休眠存续 · 全球目标未达成' : (S.win ? '本局胜利' : '本局失败');
      document.getElementById('endStats').innerHTML =
        '<span class="rl">' + (S.reason||'') + '</span>存活天数 <b>' + Math.floor(S.day) + '</b><br>'
        + '累计感染 <b>' + cumulativeReadout() + '</b> · 当前感染 <b>' + fmt2(S.inf) + '</b><br>'
        + '死亡 <b>' + fmt2(S.dead) + '</b><br>'
        + '报告国 <b>' + S.ctryCount + '/' + MAPDATA.countries.length + '</b>'
        + ' · 解药 <b>' + (S.cure >= 100 ? '100%' : cureReadout()) + '</b><br>'
        + '母体生命 <b>' + Math.ceil(motherHealth(S)) + '%</b>';
      if (challenge) challenge.end(S.day, Math.floor(S.dna));
      updateHud();
      if (strategyUI && S.strategy) strategyUI.showEnding(GameStrategy.ending(S.strategy, strategyContext(S)));
      var endScreen = document.getElementById('endScreen');
      endScreen.style.display = 'flex';
      endScreen.querySelector('.result-detail').focus({preventScroll:true});
    }
  }

  setInterval(function(){ if (S.over) checkEnd(); }, 300);

  var hudTimer = setInterval(function(){
    updateHud();
    if (!S.over && !helpOpen() && !strategyPending(S) && !document.hidden) tickFlash();
    if (!S.over) renderNodes();
    if (S.over) checkEnd();
  }, 400);

  window.addEventListener('resize', resize);
  if (window.ResizeObserver) new ResizeObserver(function(){ resize(); }).observe(wrap);
  resize();
  renderNodes();
  requestAnimationFrame(loop);
})();
