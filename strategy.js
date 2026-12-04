/* 虚构世界应对剧情：封控、联合研发、母体封存与清除目标。 */
(function (root) {
  'use strict';

  var OBSERVATION_DAYS = 45;
  var CHECK_DAYS = [15, 30];
  var WORLD_TARGET = 0.9995;
  var CONFRONTATION_DAYS = { easy: 150, normal: 120, hard: 95 };
  var ABANDON_DAYS = { easy: 120, normal: 90, hard: 75 };

  function number(value, fallback) { return Number.isFinite(value) ? value : fallback; }
  function dayOf(ctx) { return Math.max(0, number(ctx && ctx.day, 0)); }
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
  function isolated(ctx) { return new Set(uniqueIds(ctx && ctx.isolatedIds)); }
  function missingIsolation(ctx) {
    var closed = isolated(ctx);
    return reports(ctx).filter(function (id) { return !closed.has(id); });
  }
  function countryName(ctx, id) {
    var country = ctx && ctx.countries && ctx.countries[id];
    return country ? (country.n || country.name || '地区 ' + id) : '地区 ' + id;
  }
  function countryList(ctx, ids) {
    var names = ids.slice(0, 3).map(function (id) { return countryName(ctx, id); }).join('、');
    return names + (ids.length > 3 ? '等 ' + ids.length + ' 国' : '');
  }
  function health(ctx) { return number(ctx && ctx.motherHealth, 0); }
  function cure(ctx) { return Math.max(0, number(ctx && ctx.cure, 0)); }
  function cureText(ctx) { return (Math.floor(Math.min(100, cure(ctx)) * 10) / 10).toFixed(1); }
  function legacyOutcomeDue(run, ctx) {
    return !!(ctx && ctx.over) || cure(ctx) >= 100 || health(ctx) <= 0
      || (!isSealing(run) && number(ctx && ctx.coverage, 0) >= WORLD_TARGET);
  }
  function news(text) { return { type: 'news', text: text }; }
  function bulletin(title, body) {
    return { type: 'bulletin', agency: '国际应对协调组', title: title, body: body };
  }
  function record(run, day, title, choice, effect) {
    run.history.push({ day: Math.floor(day), title: title, choice: choice, effect: effect });
  }
  function copyHistory(run) {
    return run.history.map(function (entry) { return Object.assign({}, entry); });
  }
  function uniqueEvidence(entries) {
    return Array.from(new Set((Array.isArray(entries) ? entries : []).filter(function (entry) {
      return typeof entry === 'string' && entry.length > 0;
    })));
  }

  function createRun(rng) {
    rng = typeof rng === 'function' ? rng : Math.random;
    return {
      capacity: 8 + randomInt(rng, 7), teamCount: 2 + randomInt(rng, 3),
      eventDays: [30 + randomInt(rng, 16), 100 + randomInt(rng, 35), 310 + randomInt(rng, 50)],
      stage: 0, pending: null, lastChoiceDay: null, firstChoice: null,
      route: null, phase: 'planning', researchPace: null, storyClosedIds: [],
      history: [], sealStart: null, stableSince: null, baseline: [], verified: 0,
      sealResets: 0, sealCycle: 0, sealEndedAt: null, sealEndEvidence: null,
      confrontationStart: null, deadline: null, abandoned: false,
      breachDay: null, breachCount: null
    };
  }
  function isSealing(run) { return !!run && run.phase === 'sealing'; }
  function cordonReady(run, ctx) {
    var list = reports(ctx);
    return run.stage === 2 && run.route === 'cordon' && list.length > 0
      && list.length <= run.capacity && missingIsolation(ctx).length === 0;
  }
  function mainDueDay(run, ctx) {
    if (!run || run.stage >= 3) return null;
    var earliest = run.lastChoiceDay === null ? 0 : Math.ceil(run.lastChoiceDay + 25);
    if (run.stage === 2 && (cordonReady(run, ctx) || cure(ctx) >= 55)) return earliest;
    return Math.max(run.eventDays[run.stage], earliest);
  }
  function stableDays(run, ctx) {
    var end = run.sealEndedAt === null ? dayOf(ctx) : Math.min(dayOf(ctx), run.sealEndedAt);
    return run.stableSince === null ? 0 : Math.max(0, end - run.stableSince);
  }
  function observationDue(run) { return Math.ceil(run.stableSince + OBSERVATION_DAYS); }
  function sameReports(run, ctx) {
    var baseline = new Set(run.baseline);
    return reports(ctx).every(function (id) { return baseline.has(id); });
  }
  function sealingReason(run, ctx) {
    var list = reports(ctx);
    if (run.route !== 'cordon') return '此前未建立隔离路线';
    if (!list.length) return '尚无可核验的报告国';
    if (list.length > run.capacity) return '报告国 ' + list.length + ' 个，超出封存容量 ' + run.capacity + ' 个';
    var gaps = missingIsolation(ctx);
    if (gaps.length) return gaps.length + ' 个报告国尚未完全隔离';
    if (health(ctx) <= 0) return '母体已失守';
    if (cure(ctx) >= 100) return '联合研发已完成';
    return '';
  }
  function checkpointReason(run, ctx) {
    var reason = sealingReason(run, ctx);
    if (reason) return reason;
    if (!sameReports(run, ctx)) return '出现了新的报告国，观察期需要重新计时';
    return '';
  }
  function option(id, label, description, reason) {
    return { id: id, label: label, description: description, cost: 0,
      disabled: !!reason, disabledReason: reason || '' };
  }
  function closeCountries(run, ids) {
    ids = uniqueIds(ids);
    run.storyClosedIds = uniqueIds(run.storyClosedIds.concat(ids));
    return { type: 'closure', ids: ids, closed: true };
  }
  function releaseCountries(run) {
    var ids = run.storyClosedIds.slice();
    run.storyClosedIds = [];
    return { type: 'closure', ids: ids, closed: false };
  }
  function research(run, pace, reason) {
    run.researchPace = pace;
    return { type: 'research', pace: pace, start: true, reason: reason };
  }
  function confrontation(run, ctx, abandoning) {
    var day = dayOf(ctx), diff = ctx.diff === 'easy' || ctx.diff === 'hard' ? ctx.diff : 'normal';
    if (abandoning) {
      run.sealEndedAt = day;
      run.sealEndEvidence = sealEvidence(run, ctx);
    }
    run.phase = 'confrontation';
    run.confrontationStart = day;
    run.route = 'race';
    run.abandoned = !!abandoning;
    run.deadline = Math.ceil(day + (abandoning ? ABANDON_DAYS[diff] : CONFRONTATION_DAYS[diff]));
    var pace = abandoning ? 1.6 : 1.5;
    return [releaseCountries(run), research(run, pace, abandoning ? '封存中止，联合清除行动升级' : '世界对抗阶段启动'),
      bulletin('联合清除行动已启动', '联合隔离已解除，各国原有措施继续有效。第 ' + run.deadline
        + ' 天前必须达到全球覆盖目标，否则母体将被联合行动清除。联合研发继续推进，速度为基准的 ' + pace + ' 倍。')];
  }

  function pendingView(run, ctx) {
    if (!run.pending) return null;
    var list = reports(ctx), count = list.length, targets = list.slice(0, run.teamCount);
    var event = { id: run.pending.id, title: '', description: '', options: [] };
    if (run.pending.kind === 'seal-check') {
      var check = run.pending.check;
      var reason = checkpointReason(run, ctx);
      event.title = check === 1 ? '封存第一轮核验' : '封存第二轮核验';
      event.description = '连续观察已进行 ' + Math.floor(stableDays(run, ctx)) + ' 天。当前 ' + count + ' 个报告国，'
        + (count - missingIsolation(ctx).length) + ' 个已完全隔离；研发进度 ' + cureText(ctx) + '%。核验确认后仍需完成连续 45 天观察。';
      event.options = [
        option(check === 1 ? 'continue_seal' : 'ratify_seal', check === 1 ? '确认并继续观察' : '确认第二轮核验',
          '记录第 ' + check + ' 轮核验，继续封存。出现新报告或隔离缺口时，两轮核验与观察计时都会重新开始。', reason),
        option('abandon_seal', '中止封存，转入对抗', '永久放弃封存目标，解除联合隔离。研发速度升至基准的 1.6 倍，'
          + '须在第 ' + Math.ceil(dayOf(ctx) + (ctx.diff === 'easy' ? 120 : ctx.diff === 'hard' ? 75 : 90))
          + ' 天清除行动完成前达到全球覆盖目标，否则母体被清除。')
      ];
      return event;
    }
    if (run.pending.stage === 1) {
      event.title = '应对方向';
      event.description = '各国对处置方式出现分歧。当前有 ' + count + ' 个报告国，本轮有 ' + run.teamCount
        + ' 支封控队，封存体系最多容纳 ' + run.capacity + ' 国。你的选择将决定世界实际采取的行动。';
      event.options = [
        option('regional', '支持分区封控', '关闭' + (targets.length ? countryList(ctx, targets) : '首批报告国')
          + '的全部出入通道，共 ' + targets.length + ' 国；联合研发启动，速度为基准的 0.8 倍。后续将复审隔离范围。'),
        option('coalition', '支持国际联合应对', '本轮不新增联合隔离；联合研发立即启动，速度为基准的 1.2 倍。后续召开跨国应对会商。')
      ];
    } else if (run.pending.stage === 2) {
      var limitReason = count > run.capacity ? count + ' 个报告国已超过 ' + run.capacity + ' 国封存容量' : !count ? '尚无报告国' : '';
      if (run.firstChoice === 'regional') {
        event.title = '封控复审';
        event.description = '此前选择了分区封控。现在共有 ' + count + ' 个报告国，封存容量为 ' + run.capacity
          + ' 国。复审结果将决定是完成隔离圈，还是转入联合清除。';
        event.options = [
          option('expand_containment', '扩大隔离范围', '把全部 ' + count + ' 个报告国纳入联合隔离，关闭全部出入通道；'
            + '建立母体封存路线，研发速度调整为基准的 1.0 倍。', limitReason),
          option('mobilize', '转入联合清除', '解除全部联合隔离，各国原有边境措施继续有效；联合研发提速至基准的 1.35 倍。后续进入世界对抗路线。')
        ];
      } else {
        event.title = count <= run.capacity ? '联合调查复核' : '跨国应对会商';
        event.description = '此前选择了国际联合应对。当前 ' + count + ' 个国家已报告病例，'
          + (count <= run.capacity ? '仍在 ' + run.capacity + ' 国封存容量之内，可决定是否转向隔离。' : '已超出 ' + run.capacity + ' 国封存容量，会商转向联合行动。');
        event.options = [
          option('containment_trial', '建立隔离试点', '关闭全部 ' + count + ' 个报告国的出入通道，建立母体封存路线；'
            + '研发速度调整为基准的 1.0 倍。', limitReason),
          option('global_mobilization', '启动联合动员', '封控当前优先的 ' + targets.length + ' 个报告国，关闭全部出入通道；'
            + '联合研发提速至基准的 1.45 倍，后续进入世界对抗路线。')
        ];
      }
    } else {
      event.title = '母体的去向';
      event.description = '当前有 ' + count + ' 个报告国，' + (count - missingIsolation(ctx).length) + ' 个已完全隔离，'
        + '封存容量 ' + run.capacity + ' 国；研发进度 ' + cureText(ctx) + '%。本次决定会开启真正的终局目标。';
      event.options = [
        option('seal_mother', '封存母体', '停止主动进化与气泡拾取，开始连续 45 天观察，在第 15、30 天进行核验。'
          + '研发继续推进。新报告未超容量时会补封并重计 45 天、重新核验；超过容量则隔离失守。满足全部条件后，母体进入中性封存结局。', sealingReason(run, ctx)),
        option('world_confrontation', '转向世界对抗', '永久放弃封存目标，解除全部联合隔离，研发速度升至基准的 1.5 倍。'
          + '须在第 ' + Math.ceil(dayOf(ctx) + (ctx.diff === 'easy' ? 150 : ctx.diff === 'hard' ? 95 : 120))
          + ' 天清除行动完成前达到全球覆盖目标，否则母体被清除。')
      ];
    }
    return event;
  }

  function resetSeal(run, ctx, newIds, gaps) {
    var day = dayOf(ctx), list = reports(ctx);
    run.stableSince = day;
    run.baseline = list.slice();
    run.verified = 0;
    run.sealResets++;
    run.sealCycle++;
    run.pending = null;
    var cause = newIds.length ? '新增 ' + newIds.length + ' 个报告国' : '发现 ' + gaps.length + ' 国隔离缺口';
    var body = cause + '，仍在 ' + run.capacity + ' 国容量内。受影响地区已补充封控，连续 45 天观察和两轮核验重新计时。';
    record(run, day, '封存观察重启', cause, body);
    return [closeCountries(run, list), { type: 'clear_bubbles' }, bulletin('封存观察重新计时', body)];
  }
  function advance(run, ctx) {
    if (!run || !ctx || legacyOutcomeDue(run, ctx)) return [];
    var day = dayOf(ctx), list = reports(ctx), effects = [];
    if (isSealing(run)) {
      if (list.length > run.capacity) {
        if (run.breachDay === null) {
          run.breachDay = day; run.breachCount = list.length;
          run.pending = null;
          var reason = '报告国增至 ' + list.length + ' 个，超过 ' + run.capacity + ' 国封存容量，隔离体系失守。';
          record(run, day, '隔离容量突破', '封存中断', reason);
          effects.push(bulletin('隔离体系失守', reason));
        }
        return effects;
      }
      var baseline = new Set(run.baseline);
      var newIds = list.filter(function (id) { return !baseline.has(id); });
      var gaps = missingIsolation(ctx);
      if (newIds.length || gaps.length) return resetSeal(run, ctx, newIds, gaps);
      if (!run.pending && run.verified < 2 && day >= Math.ceil(run.stableSince + CHECK_DAYS[run.verified])) {
        run.pending = { id: 'seal-check-' + (run.verified + 1) + '-' + run.sealCycle,
          kind: 'seal-check', check: run.verified + 1 };
        effects.push(news('封存第 ' + (run.verified + 1) + ' 轮核验已就绪，时间暂停等待确认。'));
      }
      return effects;
    }
    if (run.phase === 'confrontation' || run.pending || run.stage >= 3) return effects;
    var due = mainDueDay(run, ctx);
    if (day >= due) {
      run.pending = { id: 'world-response-' + (run.stage + 1), kind: 'main', stage: run.stage + 1 };
      effects.push(news('世界应对出现新的分歧，时间暂停，等待你的决定。'));
    }
    return effects;
  }

  function choose(run, optionId, ctx) {
    if (!run || !ctx || !run.pending || legacyOutcomeDue(run, ctx)) return { ok: false, effects: [] };
    if (isSealing(run) && reports(ctx).length > run.capacity) return { ok: false, effects: [] };
    var event = pendingView(run, ctx);
    var selected = event.options.find(function (item) { return item.id === optionId; });
    if (!selected || selected.disabled) return { ok: false, effects: [] };
    var day = dayOf(ctx), list = reports(ctx), effects = [];
    if (run.pending.kind === 'seal-check') {
      if (optionId === 'abandon_seal') {
        effects = confrontation(run, ctx, true);
      } else {
        run.verified = run.pending.check;
        effects.push(news('封存第 ' + run.verified + ' 轮核验已记录，继续观察至连续满 45 天。'));
      }
      record(run, day, event.title, selected.label, selected.description);
      run.pending = null;
      return { ok: true, effects: effects };
    }
    var stage = run.pending.stage;
    if (stage === 1) {
      run.firstChoice = optionId;
      if (optionId === 'regional') {
        effects.push(closeCountries(run, list.slice(0, run.teamCount)));
        effects.push(research(run, 0.8, '分区封控优先'));
      } else effects.push(research(run, 1.2, '国际联合应对'));
    } else if (stage === 2) {
      if (optionId === 'expand_containment' || optionId === 'containment_trial') {
        run.route = 'cordon';
        effects.push(closeCountries(run, list));
        effects.push(research(run, 1, '隔离路线建立'));
      } else {
        run.route = 'race';
        if (optionId === 'mobilize') effects.push(releaseCountries(run));
        else effects.push(closeCountries(run, list.slice(0, run.teamCount)));
        effects.push(research(run, optionId === 'mobilize' ? 1.35 : 1.45, '联合清除动员'));
      }
    } else if (optionId === 'seal_mother') {
      run.phase = 'sealing';
      run.sealStart = day;
      run.stableSince = day;
      run.baseline = list.slice();
      run.verified = 0;
      run.sealCycle++;
      effects.push({ type: 'clear_bubbles' });
      effects.push(bulletin('母体封存观察开始', '已锁定 ' + list.length + ' 个报告国，封存容量 ' + run.capacity
        + ' 国。主动进化与气泡拾取已停止，联合研发继续推进；需要连续 45 天保持全部隔离，并完成两轮核验。'));
    } else effects = confrontation(run, ctx, false);
    run.stage = stage;
    run.lastChoiceDay = day;
    run.pending = null;
    record(run, day, event.title, selected.label, selected.description);
    effects.push(news(event.title + '：选择「' + selected.label + '」。'));
    if (stage < 3) effects.push(bulletin(event.title + '已落实', selected.description));
    return { ok: true, effects: effects };
  }

  function sealEvidence(run, ctx) {
    var list = reports(ctx), covered = list.length - missingIsolation(ctx).length;
    return ['封存始于第 ' + Math.floor(run.sealStart) + ' 天；本轮观察始于第 ' + Math.floor(run.stableSince) + ' 天',
      '已连续观察 ' + Math.floor(stableDays(run, ctx)) + ' / 45 天',
      '报告国 ' + list.length + ' / 容量 ' + run.capacity + '；实际完全隔离 ' + covered + ' 国',
      '完成核验 ' + run.verified + ' / 2；观察重启 ' + run.sealResets + ' 次',
      '母体生命 ' + Math.max(0, health(ctx)).toFixed(1) + '%；联合研发 ' + cureText(ctx) + '%'];
  }
  function outcome(run, ctx) {
    if (!run || !ctx || legacyOutcomeDue(run, ctx)) return null;
    var day = dayOf(ctx), list = reports(ctx);
    if (isSealing(run)) {
      if (run.breachDay !== null || list.length > run.capacity) {
        var count = run.breachCount === null ? list.length : run.breachCount;
        return { kind: 'loss', id: 'isolation-breached', title: '隔离失守',
          reason: '第 ' + Math.floor(run.breachDay === null ? day : run.breachDay) + ' 天，报告国达到 ' + count
            + ' 个，超过 ' + run.capacity + ' 国封存容量。隔离体系无法继续维持，母体封存失败。',
          evidence: sealEvidence(run, ctx) };
      }
      if (!run.pending && run.verified >= 2 && list.length > 0 && sameReports(run, ctx)
          && missingIsolation(ctx).length === 0 && day >= observationDue(run)) {
        return { kind: 'sealed', id: 'mother-sealed', title: '母体已封存',
          reason: '第 ' + Math.floor(day) + ' 天，连续隔离观察已满 45 天，两轮核验均完成。母体仍存活，进入封存状态，本局以封存结局结束。',
          evidence: sealEvidence(run, ctx) };
      }
    } else if (run.phase === 'confrontation' && run.deadline !== null && day >= run.deadline) {
      return { kind: 'loss', id: 'mother-cleared', title: '母体被清除',
        reason: '联合清除行动在第 ' + run.deadline + ' 天完成。此前未达到全球覆盖目标，母体被清除，本局结束。',
        evidence: ['对抗路线始于第 ' + Math.floor(run.confrontationStart) + ' 天',
          '行动截止第 ' + run.deadline + ' 天；当前第 ' + Math.floor(day) + ' 天',
          '当前全球覆盖 ' + (Math.max(0, number(ctx.coverage, 0)) * 100).toFixed(2) + '% / 99.95%',
          '联合研发 ' + cureText(ctx) + '%；清除前母体生命 ' + Math.max(0, health(ctx)).toFixed(1) + '%'] };
    }
    return null;
  }

  function objective(run, ctx) {
    var day = dayOf(ctx), list = reports(ctx);
    if (isSealing(run)) return { kind: 'sealing', title: '母体封存观察',
      description: '保持全部报告国隔离，连续观察 45 天并完成两轮核验。新报告或隔离缺口会重新计时，超过容量则失守。',
      progress: '连续 ' + Math.min(45, Math.floor(stableDays(run, ctx))) + '/45 天 · 核验 ' + run.verified + '/2 · 隔离 '
        + (list.length - missingIsolation(ctx).length) + '/' + list.length + ' 国', deadline: observationDue(run) };
    if (run.phase === 'confrontation') return { kind: 'confrontation', title: '联合清除倒计时',
      description: '在行动结束前达到原有全球覆盖目标。联合研发仍可提前完成。',
      progress: '剩余 ' + Math.max(0, Math.ceil(run.deadline - day)) + ' 天 · 全球覆盖 '
        + (Math.max(0, number(ctx.coverage, 0)) * 100).toFixed(2) + '% / 99.95%', deadline: run.deadline };
    var ready = cordonReady(run, ctx);
    return { kind: 'planning', title: ready ? '隔离复审观察' : run.stage ? '世界应对进程' : '等待首轮应对分歧',
      description: ready ? '报告国均已完成隔离，复审决定满 25 天后即可提前选择母体去向。'
        : '每次选择都会落实为封控或联合研发行动，并影响后续可选择的终局目标。',
      progress: ready ? '实际隔离 ' + list.length + '/' + list.length + ' 国 · 距抉择 ' + Math.max(0, Math.ceil(mainDueDay(run, ctx) - day)) + ' 天'
        : '主线决定 ' + run.stage + '/3 · 封存容量 ' + run.capacity + ' 国', deadline: mainDueDay(run, ctx) };
  }
  function view(run, ctx) {
    if (!run) return { pending: null, statusLines: [], history: [], nextDay: null, objective: null };
    ctx = ctx || {};
    var lines = ['封存容量 ' + run.capacity + ' 国 · 首轮封控队 ' + run.teamCount + ' 支'];
    if (run.researchPace !== null) lines.push('联合研发效率 ×' + run.researchPace.toFixed(2) + ' · 研发进度 ' + cureText(ctx) + '%');
    if (isSealing(run)) {
      lines.push('封存期间停止主动进化与气泡拾取');
      lines.push('新增报告或隔离缺口会重计 45 天，并重新进行两轮核验');
      if (run.verified < 2) lines.push('第 ' + (run.verified + 1) + ' 轮核验最早在第 '
        + Math.ceil(run.stableSince + CHECK_DAYS[run.verified]) + ' 天进行');
    } else if (run.phase === 'confrontation') {
      lines.push('封存目标已永久放弃 · 第 ' + run.deadline + ' 天执行联合清除');
      lines.push('联合隔离已解除，各国原有边境措施继续有效');
    } else if (run.stage === 2) {
      if (cordonReady(run, ctx)) lines.push('报告国均已隔离且在容量内，母体去向事件最早第 ' + mainDueDay(run, ctx) + ' 天出现');
      else if (run.route === 'cordon') lines.push('报告国全部隔离且数量在容量内时，复审满 25 天即可提前决定母体去向');
      lines.push('研发达到 55% 且距上次决定满 25 天时，也可提前决定母体去向');
    }
    return { pending: ctx.over ? null : pendingView(run, ctx), statusLines: lines, history: copyHistory(run),
      nextDay: run.pending || run.phase !== 'planning' ? null : mainDueDay(run, ctx), objective: objective(run, ctx) };
  }
  function ending(run, ctx) {
    ctx = ctx || {};
    var outcomeEvidence = uniqueEvidence(ctx.outcomeEvidence);
    if (!run || !run.history.length) return { title: '因果回顾', summary: '本局尚未作出首次世界应对决定。', history: [], evidence: outcomeEvidence };
    var summary = '本局完成 ' + run.stage + ' 次主线决定。';
    if (run.firstChoice === 'regional') {
      summary += '世界先采取分区封控。';
      if (run.stage >= 2) summary += '之后依据报告国数量复审应对。';
    } else {
      summary += '世界先启动国际联合应对。';
      if (run.stage >= 2) summary += '之后进行了跨国会商与复核。';
    }
    var evidence = [];
    if (run.sealStart !== null) {
      summary += '第 ' + Math.floor(run.sealStart) + ' 天进入母体封存观察，期间重启 ' + run.sealResets + ' 次。';
      if (run.abandoned) summary += '第 ' + Math.floor(run.sealEndedAt) + ' 天中止封存，并永久转入世界对抗。';
      evidence = run.sealEndEvidence
        ? ['封存中止时记录 · 第 ' + Math.floor(run.sealEndedAt) + ' 天'].concat(run.sealEndEvidence)
        : sealEvidence(run, ctx);
    }
    if (run.phase === 'confrontation') {
      summary += '联合清除行动截止第 ' + run.deadline + ' 天。';
      evidence.push('世界对抗截止第 ' + run.deadline + ' 天；结束时第 ' + Math.floor(dayOf(ctx)) + ' 天');
    }
    if (ctx.resultKind === 'sealed') summary += '连续观察与核验条件达成，母体以存活状态封存。';
    return { title: '因果回顾', summary: summary, history: copyHistory(run), evidence: uniqueEvidence(outcomeEvidence.concat(evidence)) };
  }

  root.GameStrategy = { createRun: createRun, advance: advance, choose: choose, view: view, ending: ending,
    outcome: outcome, isSealing: isSealing };
})(typeof globalThis !== 'undefined' ? globalThis : this);
