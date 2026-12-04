/* 公共卫生措施自动执行并发布公告；玩家自由进化，后续措施依据实际局势变化。 */
(function (root) {
  'use strict';

  var WORLD_TARGET = 0.9995;
  var CATEGORIES = ['tra', 'sym', 'abi'];
  var PLAN_FOR_CATEGORY = { tra: 'border', sym: 'clinical', abi: 'research' };
  var PLAN_NAMES = { border: '出行限制', clinical: '病例协同', research: '联合研究' };
  var PLAN_TITLES = { border: '部分地区实施临时出入境管制', clinical: '多地扩大病例排查', research: '国际联合研究计划扩大' };
  var PLANS = ['border', 'clinical', 'research'];
  var PACES = { border: [1, 1.10, 1.20], clinical: [1.10, 1.25, 1.40], research: [1.15, 1.30, 1.45] };
  var CLOSURE_DAYS = [18, 24, 30];

  // 抽象游戏门槛：日期只决定最早会商时机，病例规模决定是否升级措施。
  function caseCount(ctx) { return Math.max(0, number(ctx && ctx.caseCount, 0)); }
  function reportedCaseCount(ctx) {
    if (Number.isFinite(ctx && ctx.reportedCases)) return Math.max(0, ctx.reportedCases);
    var countries = ctx && ctx.countries;
    if (Array.isArray(countries) && countries.some(function (c) { return Number.isFinite(c.inf); })) {
      return reports(ctx).reduce(function (sum, id) {
        var c = countries[id];
        return sum + (c ? Math.max(0, number(c.inf, 0)) : 0);
      }, 0);
    }
    return caseCount(ctx);
  }
  function eligibleCountries(ctx, emergency) {
    var reported = new Set(reports(ctx));
    return uniqueIds(ctx && ctx[emergency ? 'emergencyEligibleIds' : 'responseEligibleIds'])
      .filter(function (id) { return reported.has(id); });
  }
  function reviewGate(run, ctx) {
    var cases = reportedCaseCount(ctx), regions = eligibleCountries(ctx, false).length, ready;
    if (!run || run.stage >= 3) return { ready: false, status: '' };
    if (run.stage === 0) ready = regions >= 1 && (cases >= 10000 || (cases >= 1000 && reports(ctx).length >= 3));
    else if (run.stage === 1) ready = cases >= 100000 && regions >= 3;
    else ready = cases >= 1000000 && regions >= 5;
    var status = ready ? '' : (run.stage === 0
      ? '尚无足够病例证据，联合应对未启动'
      : '持续关注病例规模与当地增长，现有措施继续执行');
    return { ready: ready, status: status, cases: cases, regions: regions };
  }

  function number(value, fallback) { return Number.isFinite(value) ? value : fallback; }
  function dayOf(ctx) { return Math.max(0, number(ctx && ctx.day, 0)); }
  function cure(ctx) { return Math.max(0, Math.min(100, number(ctx && ctx.cure, 0))); }
  function cureText(ctx) { return (Math.floor(cure(ctx) * 10) / 10).toFixed(1); }
  function briefCases(ctx) {
    var value = Math.floor(reportedCaseCount(ctx));
    if (value >= 100000000) return (value / 100000000).toFixed(1).replace(/\.0$/, '') + '亿';
    if (value >= 10000) return (value / 10000).toFixed(1).replace(/\.0$/, '') + '万';
    return value.toLocaleString('zh-CN');
  }
  function coverageText(ctx) {
    return (Math.floor(Math.max(0, Math.min(1, number(ctx && ctx.coverage, 0))) * 10000) / 100).toFixed(2) + '%';
  }
  function randomInt(rng, length) {
    var value = number(Number(rng()), 0);
    return Math.floor(Math.max(0, Math.min(1 - Number.EPSILON, value)) * length);
  }
  function uniqueIds(values) {
    return Array.from(new Set((Array.isArray(values) ? values : []).filter(function (id) {
      return Number.isInteger(id) && id >= 0;
    })));
  }
  function reports(ctx) { return uniqueIds(ctx && ctx.reportIds); }
  function countsOf(entries) {
    var counts = { tra: 0, sym: 0, abi: 0 };
    entries.forEach(function (entry) { if (CATEGORIES.indexOf(entry.cat) >= 0) counts[entry.cat]++; });
    return counts;
  }
  function countText(counts) { return '传播 ' + counts.tra + ' 项、症状 ' + counts.sym + ' 项、能力 ' + counts.abi + ' 项'; }
  function observed(ctx) {
    var seen = new Set();
    return (Array.isArray(ctx && ctx.observedEvolutions) ? ctx.observedEvolutions : []).filter(function (entry) {
      if (!entry || typeof entry.id !== 'string' || CATEGORIES.indexOf(entry.cat) < 0 || seen.has(entry.id)) return false;
      seen.add(entry.id);
      return true;
    }).map(function (entry) {
      return { id: entry.id, cat: entry.cat, name: entry.name || entry.id, automatic: !!entry.automatic };
    });
  }
  function purchased(ctx) {
    var seen = new Set();
    return (Array.isArray(ctx && ctx.purchases) ? ctx.purchases : []).filter(function (entry) {
      if (!entry || typeof entry.id !== 'string' || CATEGORIES.indexOf(entry.cat) < 0 || seen.has(entry.id)) return false;
      seen.add(entry.id);
      return true;
    });
  }
  function ended(ctx) {
    return !!(ctx && ctx.over) || cure(ctx) >= 100 || number(ctx && ctx.coverage, 0) >= WORLD_TARGET;
  }
  function countryList(ctx, ids) {
    var names = ids.slice(0, 3).map(function (id) {
      var country = ctx && ctx.countries && ctx.countries[id];
      return country ? (country.n || country.name || '地区 ' + id) : '地区 ' + id;
    }).join('、');
    return names + (ids.length > 3 ? '等 ' + ids.length + ' 国' : '');
  }
  function bulletin(title, body) { return { type: 'bulletin', agency: '公共卫生联合通报', title: title, body: body }; }
  function record(run, day, actor, title, choice, effect) {
    run.history.push({ day: Math.floor(day), actor: actor, title: title, choice: choice, effect: effect });
  }
  function copyHistory(run) { return run.history.map(function (entry) { return Object.assign({}, entry); }); }

  function createRun(rng) {
    rng = typeof rng === 'function' ? rng : Math.random;
    return {
      teamCount: 2 + randomInt(rng, 3),
      eventDays: [30 + randomInt(rng, 16), 90 + randomInt(rng, 26), 170 + randomInt(rng, 41)],
      preplans: [PLANS[randomInt(rng, 3)], PLANS[randomInt(rng, 3)], PLANS[randomInt(rng, 3)]],
      stage: 0, lastReviewDay: null, plan: null, researchPace: null,
      observedIds: [], reviews: [], history: [],
      storyClosedIds: [], closureUntil: {}, lastHumanAction: ''
    };
  }
  function earliestReviewDay(run, ctx) {
    if (!run || run.stage >= 3) return null;
    var earliest = run.lastReviewDay === null ? 0 : Math.ceil(run.lastReviewDay + 25);
    if ((run.stage === 1 && reports(ctx).length >= 20) || (run.stage === 2 && cure(ctx) >= 55)) return earliest;
    return Math.max(run.eventDays[run.stage], earliest);
  }
  function closeCountries(run, ids, until) {
    ids = uniqueIds(ids);
    run.storyClosedIds = uniqueIds(run.storyClosedIds.concat(ids));
    ids.forEach(function (id) { run.closureUntil[id] = Math.max(run.closureUntil[id] || 0, until); });
    return { type: 'closure', ids: ids, closed: true };
  }
  function expireClosures(run, ctx) {
    var day = dayOf(ctx);
    var expired = run.storyClosedIds.filter(function (id) { return day >= run.closureUntil[id]; });
    if (!expired.length) return [];
    var expiredSet = new Set(expired);
    run.storyClosedIds = run.storyClosedIds.filter(function (id) { return !expiredSet.has(id); });
    expired.forEach(function (id) { delete run.closureUntil[id]; });
    var detail = countryList(ctx, expired) + '的临时联合出行限制已到期。各国自身的机场、港口与陆路措施继续有效。';
    record(run, day, 'human', '临时出行限制到期', '管制安排已更新', detail);
    run.lastHumanAction = detail;
    return [{ type: 'closure', ids: expired, closed: false }, bulletin('临时出行限制到期',
      expired.length + ' 个地区的临时限制到期。已有本国管制不受影响。')];
  }
  function reviewObservation(run, ctx) {
    var all = observed(ctx), baseline = new Set(run.observedIds);
    var changes = all.filter(function (entry) { return !baseline.has(entry.id); });
    var counts = countsOf(changes), automatic = changes.filter(function (entry) { return entry.automatic; }).length;
    var maximum = Math.max(counts.tra, counts.sym, counts.abi);
    var leaders = CATEGORIES.filter(function (category) { return counts[category] === maximum; });
    var dominant = maximum > 0 && leaders.length === 1 ? leaders[0] : null;
    var plan = run.stage > 0 && dominant ? PLAN_FOR_CATEGORY[dominant] : run.preplans[run.stage];
    var explanation;
    if (run.stage === 0) explanation = '卫生部门已汇总病例通报与病原体变化，开展联合应对。';
    else if (dominant === 'tra') explanation = '新增的传播变化已纳入病例监测记录。';
    else if (dominant === 'sym') explanation = '新增症状表现已纳入病例监测记录。';
    else if (dominant === 'abi') explanation = '病原体变化已纳入联合研究记录。';
    else explanation = '相关部门依据现有病例通报安排应对工作。';
    return { all: all, changes: changes, counts: counts, automatic: automatic, dominant: dominant,
      plan: plan, explanation: explanation };
  }
  function humanReview(run, ctx) {
    var stage = run.stage + 1, index = run.stage, day = dayOf(ctx), list = eligibleCountries(ctx, false);
    var observation = reviewObservation(run, ctx), plan = observation.plan, effects = [], detail, mechanics = '';
    var pace = PACES[plan][index];
    var evidence = '已公开通报地区的现有病例 ' + Math.floor(reportedCaseCount(ctx)).toLocaleString('zh-CN') + ' 例，'
      + list.length + ' 个地区的疫情仍在扩大。';
    if (plan === 'border') {
      var targets = list.slice(0, run.teamCount * (stage === 1 ? 1 : 2));
      var until = Math.ceil(day + CLOSURE_DAYS[index]);
      if (targets.length) effects.push(closeCountries(run, targets, until));
      detail = targets.length ? '有关部门对' + countryList(ctx, targets) + '实施临时出行限制，关闭航空、海运和陆路出入通道至第 ' + until + ' 天，相关跨国传播路线同步中断。'
        : '目前没有达到当地升级条件的地区，不实施临时出行限制。';
    } else if (plan === 'clinical') {
      var level = stage === 3 ? 3 : 2;
      var clinicalTargets = level === 3 ? eligibleCountries(ctx, true) : list;
      if (clinicalTargets.length) effects.push({ type: 'response', ids: clinicalTargets.slice(), level: level });
      detail = clinicalTargets.length ? '卫生部门对 ' + clinicalTargets.length + ' 个地区加强病例排查与接触管理，'
        + (level === 3 ? '开展应急处置，' : '协调本地医疗与防护工作，') + '已有更高等级措施继续保持。'
        : '目前没有地区需要扩大本地防控措施，继续关注当地病例。';
      if (clinicalTargets.length) mechanics = level === 3 ? '实际效果：当地红色气泡传播事件被拦截。' : '实际效果：协同应对地区的红色气泡传播事件效果保留 40%。';
      if (clinicalTargets.length) mechanics += '各国应对等级同时累加解药研发压力。';
    } else {
      detail = '联合研究资源进一步集中；已有国家措施与未到期的联合限制继续执行。';
    }
    if (reports(ctx).length > list.length) detail += '当地病例尚不足以支持扩大措施的地区，不纳入此次出行限制或应急安排。';
    detail = evidence + detail + '联合研究投入加成 ×' + pace.toFixed(2) + '。';
    var title = PLAN_TITLES[plan];
    if (plan === 'clinical' && clinicalTargets.length <= 1) title = '局部地区扩大病例排查';
    if (plan === 'clinical' && !clinicalTargets.length) title = '联合研究投入调整';
    if (plan === 'research' && !ctx.cureOn) title = '国际联合研究计划启动';
    effects.push({ type: 'research', pace: pace, start: true, reason: title });
    var fullDetail = observation.explanation + detail + mechanics;
    record(run, day, 'human', title, '已执行', fullDetail);
    run.reviews.push({ day: day, plan: plan, cases: reportedCaseCount(ctx), regions: list.length, counts: observation.counts, automatic: observation.automatic,
      dominant: stage > 1 ? observation.dominant : null, explanation: observation.explanation });
    run.observedIds = observation.all.map(function (entry) { return entry.id; });
    run.stage = stage;
    run.lastReviewDay = day;
    run.plan = plan;
    run.researchPace = pace;
    run.lastHumanAction = fullDetail;
    var shortDetail = '现有病例 ' + briefCases(ctx) + ' 例，';
    if (plan === 'border') shortDetail += targets.length
      ? targets.length + ' 个地区暂停跨境出行至第 ' + until + ' 天。'
      : '未新增出行限制。';
    else if (plan === 'clinical') shortDetail += clinicalTargets.length
      ? clinicalTargets.length + ' 个地区加强' + (level === 3 ? '应急处置' : '排查与接触管理') + '。'
      : '未新增本地应急措施。';
    else shortDetail += '联合研究计划' + (ctx.cureOn ? '扩大' : '启动') + '。';
    shortDetail += '联合研究投入加成 ×' + pace.toFixed(2) + '。';
    effects.push(bulletin(title, shortDetail));
    return effects;
  }
  function advance(run, ctx) {
    if (!run || !ctx || ended(ctx)) return [];
    var effects = expireClosures(run, ctx);
    if (run.stage >= 3 || !reviewGate(run, ctx).ready) return effects;
    return dayOf(ctx) >= earliestReviewDay(run, ctx) ? effects.concat(humanReview(run, ctx)) : effects;
  }
  function objective(run, ctx) {
    return { kind: 'evolution', title: '防控动态', description: '', progress: '', deadline: '' };
  }
  function view(run, ctx) {
    if (!run) return { headline: '', compactStatus: '', statusLines: [], history: [], nextDay: null, reviewStatus: '', objective: null };
    ctx = ctx || {};
    var countries = Array.isArray(ctx.countries) ? ctx.countries : [];
    var restricted = countries.filter(function (c) { return c.storyClosure || c.airC || c.seaC || c.landC; }).length;
    restricted = Math.max(restricted, run.storyClosedIds.length);
    var localControls = countries.filter(function (c) { return c.airC || c.seaC || c.landC; }).length;
    var responseCount = countries.filter(function (c) { return c.responseLevel >= 2; }).length;
    var emergencyCount = countries.filter(function (c) { return c.responseLevel >= 3; }).length;
    var headline = ctx.over ? '本局结束' : restricted ? restricted + ' 个地区出行受限'
      : ctx.cureOn ? '联合研究进行中' : reports(ctx).length ? reports(ctx).length + ' 个地区已通报' : '尚无公开通报';
    var lines = [], compactStatus = '';
    if (run.storyClosedIds.length) {
      var remaining = run.storyClosedIds.map(function (id) { return Math.max(0, Math.ceil(run.closureUntil[id] - dayOf(ctx))); });
      var first = Math.min.apply(Math, remaining), last = Math.max.apply(Math, remaining);
      var duration = (first === last ? first : first + '–' + last) + ' 天';
      compactStatus = '临时管制剩 ' + duration;
      lines.push('临时管制：' + run.storyClosedIds.length + ' 国，剩 ' + duration);
    }
    if (localControls) lines.push('本国交通管制：' + localControls + ' 国');
    if (responseCount) lines.push('病例处置：' + responseCount + ' 国' + (emergencyCount ? '，其中应急 ' + emergencyCount + ' 国' : ''));
    if (run.researchPace !== null) {
      var research = '联合研究投入加成 ×' + run.researchPace.toFixed(2);
      lines.push(research);
      if (!compactStatus) compactStatus = research;
    }
    return { headline: headline, compactStatus: ctx.over ? '' : compactStatus, statusLines: lines, history: copyHistory(run),
      nextDay: null, reviewStatus: '', objective: objective(run, ctx) };
  }
  function ending(run, ctx) {
    ctx = ctx || {};
    var purchases = purchased(ctx), actual = observed(ctx);
    var summary = '主动进化 ' + purchases.length + ' 项。';
    if (ctx.win) summary += '全球感染目标达成。';
    else if (ctx.over && cure(ctx) >= 100) summary += '解药率先完成。';
    else if (ctx.over) summary += ctx.reason || '本局按原有生存条件结束。';
    var automatic = actual.filter(function (entry) { return entry.automatic; }).length;
    var evidence = ['进化：' + countText(countsOf(actual)) + '；自动突变 ' + automatic + ' 项',
      '全球累计感染 ' + coverageText(ctx) + '；解药研发 ' + cureText(ctx) + '%'];
    if (run && run.plan) evidence.push('最终人类措施：' + PLAN_NAMES[run.plan] + '；联合研究投入加成 ×' + run.researchPace.toFixed(2));
    return { title: '因果回顾', summary: summary, history: run ? copyHistory(run) : [], evidence: evidence };
  }

  root.GameStrategy = { createRun: createRun, advance: advance, view: view, ending: ending };
})(typeof globalThis !== 'undefined' ? globalThis : this);
