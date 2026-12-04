/* 人类复评自动执行并发布公告；玩家自由进化，后续措施依据实际进化变化。 */
(function (root) {
  'use strict';

  var WORLD_TARGET = 0.9995;
  var CATEGORIES = ['tra', 'sym', 'abi'];
  var PLAN_FOR_CATEGORY = { tra: 'border', sym: 'clinical', abi: 'research' };
  var PLAN_NAMES = { border: '出行限制', clinical: '病例协同', research: '联合研究' };
  var PLANS = ['border', 'clinical', 'research'];
  var PACES = { border: [1, 1.10, 1.20], clinical: [1.10, 1.25, 1.40], research: [1.15, 1.30, 1.45] };
  var CLOSURE_DAYS = [18, 24, 30];

  function number(value, fallback) { return Number.isFinite(value) ? value : fallback; }
  function dayOf(ctx) { return Math.max(0, number(ctx && ctx.day, 0)); }
  function cure(ctx) { return Math.max(0, Math.min(100, number(ctx && ctx.cure, 0))); }
  function cureText(ctx) { return (Math.floor(cure(ctx) * 10) / 10).toFixed(1); }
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
  function bulletin(title, body) { return { type: 'bulletin', agency: '国际应对协调组', title: title, body: body }; }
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
  function nextReviewDay(run, ctx) {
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
    record(run, day, 'human', '临时出行限制到期', '人类调度已执行', detail);
    run.lastHumanAction = detail;
    return [{ type: 'closure', ids: expired, closed: false }, bulletin('临时出行限制到期', detail)];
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
    if (run.stage === 0) {
      explanation = '首轮采用本局预案「' + PLAN_NAMES[plan] + '」。目前已观测到' + countText(counts) + '，其中自动突变 ' + automatic + ' 项。';
    } else {
      explanation = '自上次复评以来，新增' + countText(counts) + '，其中自动突变 ' + automatic + ' 项。';
      if (dominant) explanation += '本轮以新增最多的' + { tra: '传播', sym: '症状', abi: '能力' }[dominant] + '变化为依据，转向「' + PLAN_NAMES[plan] + '」。';
      else explanation += (maximum === 0 ? '本轮没有新增进化，' : '新增类别并列，') + '人类采用本局备用预案「' + PLAN_NAMES[plan] + '」。';
    }
    return { all: all, changes: changes, counts: counts, automatic: automatic, dominant: dominant,
      plan: plan, explanation: explanation };
  }
  function humanReview(run, ctx) {
    var stage = run.stage + 1, index = run.stage, day = dayOf(ctx), list = reports(ctx);
    var observation = reviewObservation(run, ctx), plan = observation.plan, effects = [], detail;
    var pace = PACES[plan][index], previousPace = run.researchPace;
    if (plan === 'border') {
      var targets = list.slice(0, run.teamCount * (stage === 1 ? 1 : 2));
      var until = Math.ceil(day + CLOSURE_DAYS[index]);
      effects.push(closeCountries(run, targets, until));
      detail = targets.length ? '人类对' + countryList(ctx, targets) + '实施临时出行限制，关闭航空、海运和陆路出入通道至第 ' + until + ' 天，相关跨国传播路线同步中断。'
        : '目前没有需要纳入临时出行限制的报告国。';
    } else if (plan === 'clinical') {
      var level = stage === 3 ? 3 : 2;
      effects.push({ type: 'response', ids: list.slice(), level: level });
      detail = '人类对 ' + list.length + ' 个报告国持续落实最低「' + (level === 3 ? '应急动员' : '协同应对') + '」要求，已有更高等级措施继续保持。';
      if (list.length) detail += level === 3 ? '当地红色气泡传播事件会被拦截。' : '当地红色气泡传播事件的效果最多保留 40%。';
      if (list.length) detail += '各国应对等级同时累加解药研发压力。';
    } else {
      detail = '人类集中联合研究资源，本轮不新增临时出行限制；已有国家措施与未到期的联合限制继续执行。';
    }
    detail += '联合研发效率' + (previousPace === null ? '设为' : '由 ×' + previousPace.toFixed(2) + ' 调整为') + ' ×' + pace.toFixed(2) + '。';
    effects.push({ type: 'research', pace: pace, start: true, reason: '人类复评：' + PLAN_NAMES[plan] });
    var fullDetail = observation.explanation + detail;
    var title = '人类复评：' + PLAN_NAMES[plan];
    record(run, day, 'human', title, '已执行', fullDetail);
    run.reviews.push({ day: day, plan: plan, counts: observation.counts, automatic: observation.automatic,
      dominant: stage > 1 ? observation.dominant : null, explanation: observation.explanation });
    run.observedIds = observation.all.map(function (entry) { return entry.id; });
    run.stage = stage;
    run.lastReviewDay = day;
    run.plan = plan;
    run.researchPace = pace;
    run.lastHumanAction = fullDetail;
    effects.push(bulletin(title, detail));
    return effects;
  }
  function advance(run, ctx) {
    if (!run || !ctx || ended(ctx)) return [];
    var effects = expireClosures(run, ctx);
    if (run.stage >= 3) return effects;
    return dayOf(ctx) >= nextReviewDay(run, ctx) ? effects.concat(humanReview(run, ctx)) : effects;
  }
  function objective(run, ctx) {
    var counts = countsOf(observed(ctx));
    return { kind: 'evolution', title: '人类应对动态',
      description: '公告记录已生效的人类措施。自行判断传播、症状、能力的进化时机；传播受阻或解药完成会影响胜负。',
      progress: '传播 ' + counts.tra + ' · 症状 ' + counts.sym + ' · 能力 ' + counts.abi
        + ' · 人类：' + (run.plan ? PLAN_NAMES[run.plan] : '等待复评'), deadline: nextReviewDay(run, ctx) };
  }
  function view(run, ctx) {
    if (!run) return { statusLines: [], history: [], nextDay: null, objective: null };
    ctx = ctx || {};
    var lines = ['公告与广播不暂停时间。传播、症状、能力均可在原进化树自行安排。'];
    if (run.plan) lines.push('当前人类措施：' + PLAN_NAMES[run.plan] + ' · 联合研发效率 ×' + run.researchPace.toFixed(2)
      + ' · 研发进度 ' + cureText(ctx) + '%');
    if (run.storyClosedIds.length) {
      var groups = {};
      run.storyClosedIds.forEach(function (id) { var until = run.closureUntil[id]; groups[until] = (groups[until] || 0) + 1; });
      lines.push('临时出行限制：' + Object.keys(groups).sort(function (a, b) { return Number(a) - Number(b); })
        .map(function (until) { return groups[until] + ' 国至第 ' + until + ' 天'; }).join('；') + '。到期不解除各国自身措施。');
    }
    if (run.lastHumanAction) lines.push('最近人类行动：' + run.lastHumanAction);
    if (run.stage === 1) lines.push('报告国达到 20 且距上次复评满 25 天，下一次复评可提前。');
    if (run.stage === 2) lines.push('研发达到 55% 且距上次复评满 25 天，下一次复评可提前。');
    if (run.stage >= 3) lines.push('本局复评已完成，继续原有感染目标与解药竞争。');
    return { statusLines: lines, history: copyHistory(run),
      nextDay: ctx.over ? null : nextReviewDay(run, ctx), objective: objective(run, ctx) };
  }
  function ending(run, ctx) {
    ctx = ctx || {};
    var purchases = purchased(ctx), actual = observed(ctx);
    var summary = '本局自主完成 ' + purchases.length + ' 项进化。';
    if (ctx.win) summary += '全球感染目标达成。';
    else if (ctx.over && cure(ctx) >= 100) summary += '人类联合解药先完成，本局结束。';
    else if (ctx.over) summary += ctx.reason || '本局按原有生存条件结束。';
    var automatic = actual.filter(function (entry) { return entry.automatic; }).length;
    var evidence = ['主动购买：' + countText(countsOf(purchases)), '实际已拥有：' + countText(countsOf(actual)) + '；含自动突变 ' + automatic + ' 项',
      '全球累计感染 ' + coverageText(ctx) + '；解药研发 ' + cureText(ctx) + '%'];
    if (run && run.plan) evidence.push('最终人类措施：' + PLAN_NAMES[run.plan] + '；研发效率 ×' + run.researchPace.toFixed(2));
    if (run && run.reviews.length > 1) {
      var last = run.reviews[run.reviews.length - 1];
      evidence.push('最后一次复评依据：' + last.explanation);
    }
    return { title: '因果回顾', summary: summary, history: run ? copyHistory(run) : [], evidence: evidence };
  }

  root.GameStrategy = { createRun: createRun, advance: advance, view: view, ending: ending };
})(typeof globalThis !== 'undefined' ? globalThis : this);
