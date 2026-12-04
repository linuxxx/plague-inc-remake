/* 虚构母体应对：人类自行行动，玩家只决定母体的防护、进化与休眠。 */
(function (root) {
  'use strict';

  var DORMANT_DAYS = 45;
  var STRIKE_DAYS = [15, 30];
  var WORLD_TARGET = 0.9995;
  var CLEARANCE_DAYS = { easy: 150, normal: 120, hard: 95 };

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
  function health(ctx) { return Math.max(0, number(ctx && ctx.motherHealth, 0)); }
  function damage(ctx) { return Math.max(0, number(ctx && ctx.coreDamage, 0)); }
  function cure(ctx) { return Math.max(0, number(ctx && ctx.cure, 0)); }
  function cureText(ctx) { return (Math.floor(Math.min(100, cure(ctx)) * 10) / 10).toFixed(1); }
  function coverageText(ctx) { return (Math.max(0, number(ctx && ctx.coverage, 0)) * 100).toFixed(2) + '%'; }
  function countryList(ctx, ids) {
    var names = ids.slice(0, 3).map(function (id) {
      var c = ctx && ctx.countries && ctx.countries[id];
      return c ? (c.n || c.name || '地区 ' + id) : '地区 ' + id;
    }).join('、');
    return names + (ids.length > 3 ? '等 ' + ids.length + ' 国' : '');
  }
  function news(text) { return { type: 'news', text: text }; }
  function bulletin(title, body) {
    return { type: 'bulletin', agency: '国际应对协调组', title: title, body: body };
  }
  function record(run, day, actor, title, choice, effect) {
    run.history.push({ day: Math.floor(day), actor: actor, title: title, choice: choice, effect: effect });
  }
  function uniqueEvidence(entries) {
    return Array.from(new Set((Array.isArray(entries) ? entries : []).filter(function (entry) {
      return typeof entry === 'string' && entry.length > 0;
    })));
  }
  function isDormant(run) { return !!run && run.phase === 'dormant'; }
  function rootOutcomeDue(run, ctx) {
    return !!(ctx && ctx.over) || cure(ctx) >= 100
      || (!isDormant(run) && number(ctx && ctx.coverage, 0) >= WORLD_TARGET)
      || (health(ctx) <= 0 && damage(ctx) < 100);
  }
  function cannotAct(run, ctx) {
    return rootOutcomeDue(run, ctx) || damage(ctx) >= 100
      || (run.deadline !== null && dayOf(ctx) >= run.deadline);
  }

  function createRun(rng) {
    rng = typeof rng === 'function' ? rng : Math.random;
    return {
      capacity: 8 + randomInt(rng, 7), teamCount: 2 + randomInt(rng, 3),
      eventDays: [30 + randomInt(rng, 16), 90 + randomInt(rng, 26), 150 + randomInt(rng, 31)],
      firstResearchPace: randomInt(rng, 2) ? 1.15 : 1,
      strikeDamage: [20 + randomInt(rng, 16), 20 + randomInt(rng, 11), 25 + randomInt(rng, 11)],
      stage: 0, pending: null, lastActionDay: null, lastHumanAction: '',
      firstChoice: null, secondChoice: null, choicesMade: 0,
      phase: 'planning', researchPace: null, storyClosedIds: [], closureUntil: {}, history: [],
      shieldCharges: 0, blockedStrikes: 0, appliedDamage: 0,
      symLockUntil: 0, abiLockUntil: 0, dormantPrepared: false,
      dormantStart: null, dormantChecks: 0, dormantResponses: 0,
      dormantEndedAt: null, dormantEndEvidence: null, awakened: false,
      clearanceStart: null, confrontationStart: null, deadline: null
    };
  }
  function nextHumanDay(run, ctx) {
    if (!run || run.stage >= 3) return null;
    var earliest = run.lastActionDay === null ? 0 : Math.ceil(run.lastActionDay + 25);
    if (run.stage === 2 && cure(ctx) >= 55) return earliest;
    return Math.max(run.eventDays[run.stage], earliest);
  }
  function dormantDays(run, ctx) {
    if (run.dormantStart === null) return 0;
    var end = run.dormantEndedAt === null ? dayOf(ctx) : Math.min(dayOf(ctx), run.dormantEndedAt);
    return Math.max(0, end - run.dormantStart);
  }
  function dormantEndDay(run) { return Math.ceil(run.dormantStart + DORMANT_DAYS); }
  function evolutionLock(run, ctx, category) {
    if (!run) return '';
    if (isDormant(run)) return '核心休眠中，主动进化已暂停';
    var day = dayOf(ctx);
    if (category === 'sym' && day < run.symLockUntil) return '加固外壳：症状进化暂停至第 ' + run.symLockUntil + ' 天';
    if (category === 'abi' && day < run.abiLockUntil) return '准备休眠：能力进化暂停至第 ' + run.abiLockUntil + ' 天';
    return '';
  }
  function mutationAllowed(run, ctx, category) { return !evolutionLock(run, ctx, category); }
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
    var ids = new Set(expired);
    run.storyClosedIds = run.storyClosedIds.filter(function (id) { return !ids.has(id); });
    expired.forEach(function (id) { delete run.closureUntil[id]; });
    var detail = countryList(ctx, expired) + '的临时联合隔离已按人类调度计划到期，转为各国常规措施。各国自己的机场、港口和陆路封锁不会因此解除。';
    record(run, day, 'human', '临时联合隔离到期', '人类调度已执行', detail);
    run.lastHumanAction = detail;
    return [{ type: 'closure', ids: expired, closed: false }, bulletin('临时联合隔离到期', detail)];
  }
  function research(run, pace, reason) {
    run.researchPace = pace;
    return { type: 'research', pace: pace, start: true, reason: reason };
  }
  function humanStrike(run, ctx, amount, title) {
    var blocked = run.shieldCharges > 0;
    if (blocked) { run.shieldCharges--; run.blockedStrikes++; }
    else run.appliedDamage += amount;
    var detail = blocked
      ? '人类发动 ' + amount + ' 点核心打击。母体外壳消耗一层，完全抵挡本次打击；其他生命压力仍然存在。'
      : '人类发动 ' + amount + ' 点核心打击。母体没有可用外壳，核心损伤增加 ' + amount + ' 点，生命上限随之降低。';
    record(run, dayOf(ctx), 'human', title, blocked ? '外壳抵挡' : '核心受损', detail);
    var effects = [bulletin(title, detail)];
    if (!blocked) effects.push({ type: 'core_damage', amount: amount, reason: detail });
    return { effects: effects, detail: detail, blocked: blocked };
  }
  function humanPhase(run, ctx) {
    var stage = run.stage + 1, day = dayOf(ctx), list = reports(ctx), targets, effects = [], detail, title;
    if (stage === 1) {
      targets = list.slice(0, run.teamCount);
      title = '首轮人类封控已执行';
      detail = '人类已临时封锁' + (targets.length ? countryList(ctx, targets) : '本轮已发现地区') + '的出入通道（' + targets.length
        + ' 个报告国），调度期至第 ' + Math.ceil(day + 24) + ' 天，届时转为各国常规措施。联合研发已启动，效率为基准的 ' + run.firstResearchPace + ' 倍。';
      effects.push(closeCountries(run, targets, Math.ceil(day + 24)), research(run, run.firstResearchPace, '人类首轮联合应对'));
    } else if (stage === 2) {
      targets = list.length <= run.capacity ? list : list.slice(0, run.teamCount * 2);
      title = '人类扩大封控并清剿母体';
      detail = '人类已将 ' + targets.length + ' 个优先报告国纳入临时联合隔离，调度期至第 ' + Math.ceil(day + 36)
        + ' 天，届时转为各国常规措施。联合研发效率升至 1.35 倍。';
      effects.push(closeCountries(run, targets, Math.ceil(day + 36)), research(run, 1.35, '人类第二轮联合应对'));
    } else {
      var diff = ctx.diff === 'easy' || ctx.diff === 'hard' ? ctx.diff : 'normal';
      run.clearanceStart = day;
      run.deadline = Math.ceil(day + CLEARANCE_DAYS[diff]);
      title = '人类联合清除行动已启动';
      detail = '人类维持各国常规措施与尚未到期的临时联合隔离，联合研发效率升至 1.5 倍，并已将最终清除日期定为第 ' + run.deadline
        + ' 天。母体的选择不能取消人类措施或推迟这一日期。';
      effects.push(research(run, 1.5, '人类联合清除行动启动'));
    }
    record(run, day, 'human', title, '已执行', detail);
    effects.push(bulletin(title, detail));
    if (stage === 2) {
      var strike = humanStrike(run, ctx, run.strikeDamage[0], '首次母体核心清剿');
      effects = effects.concat(strike.effects);
      detail += strike.detail;
    }
    run.stage = stage;
    run.lastActionDay = day;
    run.lastHumanAction = detail;
    run.pending = { id: 'mother-response-' + stage, kind: 'main', stage: stage, humanAction: detail };
    effects.push(news('人类行动已生效，时间暂停。母体需要决定如何应对。'));
    return effects;
  }
  function dormantReason(run, ctx) {
    if (run.awakened) return '已主动苏醒，本局无法再次休眠';
    if (!run.dormantPrepared) return '此前未选择准备核心休眠';
    if (number(ctx && ctx.systemLevel, 1) < 2) return '母体需达到 2 级，才能维持核心休眠';
    if (health(ctx) < 25) return '母体生命需至少 25%，当前 ' + health(ctx).toFixed(1) + '%';
    if (cure(ctx) >= 100) return '人类已完成联合研发';
    return '';
  }
  function option(id, label, description, reason) {
    return { id: id, label: label, description: description, cost: 0,
      disabled: !!reason, disabledReason: reason || '' };
  }
  function pendingView(run, ctx) {
    if (!run.pending) return null;
    var pending = run.pending;
    var event = { id: pending.id, title: '', description: pending.humanAction || '', options: [] };
    event.description += ' 当前母体生命 ' + health(ctx).toFixed(1) + '%，外壳 ' + run.shieldCharges + ' 层。';
    if (pending.kind === 'dormant-strike') {
      event.title = '休眠核心遭遇第 ' + pending.check + ' 轮清剿';
      event.description += ' 已休眠 ' + Math.floor(dormantDays(run, ctx)) + ' 天，存续目标是连续 45 天。';
      event.options = [
        option('remain_dormant', '维持休眠', '继续关闭主动进化与气泡拾取，承受后续清剿。'
          + (pending.check === 1 ? '下一轮预计为 ' + run.strikeDamage[2] + ' 点核心打击。' : '两轮清剿已发生，存活至第 ' + dormantEndDay(run) + ' 天即可完成休眠存续。')),
        option('wake_core', '苏醒，继续应战', '永久放弃本局休眠存续目标，解除母体自身的进化限制，恢复气泡拾取。'
          + '人类封锁与研发继续，最终清除日期仍为第 ' + run.deadline + ' 天。')
      ];
      return event;
    }
    if (pending.stage === 1) {
      event.title = '封控之下，母体如何应对';
      event.description += ' 已侦知首次清剿将造成 ' + run.strikeDamage[0] + ' 点核心打击。';
      event.options = [
        option('guard_core', '加固母体外壳', '形成一层外壳，可完整抵挡下一次人类核心打击。代价是症状进化与症状突变暂停至第 '
          + Math.ceil(dayOf(ctx) + 18) + ' 天；传播、能力和母体升级仍可进行。人类封锁不受影响。'),
        option('keep_evolving', '保持进化节奏', '所有类别继续正常进化，不获得防护外壳。首次清剿将直接造成 '
          + run.strikeDamage[0] + ' 点核心损伤；母体必须承担这个后果。')
      ];
    } else if (pending.stage === 2) {
      event.title = run.firstChoice === 'guard_core' ? '外壳承受清剿后的抉择' : '核心受损后的抉择';
      event.options = [
        option('prepare_dormancy', '准备核心休眠', '保留后续休眠存续的机会，并形成一层外壳。能力进化与能力突变暂停至第 '
          + Math.ceil(dayOf(ctx) + 25) + ' 天；传播、症状和母体升级仍可进行。正式休眠还需母体 2 级、生命至少 25%。'),
        option('stay_active', '维持母体活跃', '不暂停任何进化类别，也不补充外壳。母体放弃休眠准备，后续只能继续应战，争取在清除日期前完成全球覆盖目标。')
      ];
    } else {
      event.title = run.dormantPrepared ? '清除行动逼近：休眠还是应战' : '清除行动逼近：母体继续应战';
      event.options = [
        option('hibernate_core', '进入核心休眠', '停止主动进化、突变、气泡拾取和被动 DNA，保存核心连续 45 天。人类仍会在休眠第 15、30 天发动 '
          + run.strikeDamage[1] + '、' + run.strikeDamage[2] + ' 点打击；存活并两次决定维持休眠后，以「余种未灭」结束。此结局不算全球胜利。', dormantReason(run, ctx)),
        option('stay_awake', '继续进化应战', '保持母体活跃，继续购买进化、收集气泡。必须在第 ' + run.deadline
          + ' 天人类清除行动完成前达到全球覆盖目标；人类封锁和联合研发继续，不会因母体的选择取消。')
      ];
    }
    return event;
  }

  function advance(run, ctx) {
    if (!run || !ctx || cannotAct(run, ctx)) return [];
    var effects = expireClosures(run, ctx);
    if (run.pending) return effects;
    var day = dayOf(ctx);
    if (isDormant(run)) {
      if (run.dormantChecks < STRIKE_DAYS.length
          && day >= Math.ceil(run.dormantStart + STRIKE_DAYS[run.dormantChecks])) {
        var check = run.dormantChecks + 1;
        var strike = humanStrike(run, ctx, run.strikeDamage[check], '休眠期第 ' + check + ' 轮清剿');
        run.dormantChecks = check;
        run.lastHumanAction = strike.detail;
        run.pending = { id: 'dormant-strike-' + check, kind: 'dormant-strike', check: check, humanAction: strike.detail };
        strike.effects.push(news('人类清剿已发生，母体需要决定继续休眠还是苏醒。'));
        return effects.concat(strike.effects);
      }
      return effects;
    }
    if (run.phase === 'confrontation' || run.stage >= 3) return effects;
    return day >= nextHumanDay(run, ctx) ? effects.concat(humanPhase(run, ctx)) : effects;
  }
  function dormantEvidence(run, ctx) {
    return ['核心休眠始于第 ' + Math.floor(run.dormantStart) + ' 天',
      '连续休眠 ' + Math.floor(dormantDays(run, ctx)) + ' / 45 天；已遭清剿 ' + run.dormantChecks + ' / 2 次',
      '维持休眠回应 ' + run.dormantResponses + ' / 2 次；剩余外壳 ' + run.shieldCharges + ' 层',
      '核心累计损伤 ' + damage(ctx).toFixed(1) + ' 点；母体生命 ' + health(ctx).toFixed(1) + '%',
      '人类联合研发 ' + cureText(ctx) + '%；最终清除日期第 ' + run.deadline + ' 天'];
  }
  function choose(run, optionId, ctx) {
    if (!run || !ctx || !run.pending || cannotAct(run, ctx)) return { ok: false, effects: [] };
    var event = pendingView(run, ctx);
    var selected = event.options.find(function (entry) { return entry.id === optionId; });
    if (!selected || selected.disabled) return { ok: false, effects: [] };
    var day = dayOf(ctx), effects = [];
    if (run.pending.kind === 'dormant-strike') {
      if (optionId === 'wake_core') {
        run.dormantEndedAt = day;
        run.dormantEndEvidence = dormantEvidence(run, ctx);
        run.awakened = true;
        run.dormantPrepared = false;
        run.phase = 'confrontation';
        run.confrontationStart = day;
        run.symLockUntil = 0; run.abiLockUntil = 0;
        effects.push(news('母体主动苏醒，进化与拾取恢复。人类的封控和第 ' + run.deadline + ' 天清除计划仍在执行。'));
      } else {
        run.dormantResponses = run.pending.check;
        effects.push(news('母体决定承受第 ' + run.pending.check + ' 轮清剿后继续休眠。'));
      }
    } else {
      run.choicesMade++;
      if (run.pending.stage === 1) {
        run.firstChoice = optionId;
        if (optionId === 'guard_core') {
          run.shieldCharges++;
          run.symLockUntil = Math.ceil(day + 18);
        }
      } else if (run.pending.stage === 2) {
        run.secondChoice = optionId;
        run.dormantPrepared = optionId === 'prepare_dormancy';
        if (run.dormantPrepared) {
          run.shieldCharges++;
          run.abiLockUntil = Math.ceil(day + 25);
        }
      } else if (optionId === 'hibernate_core') {
        run.phase = 'dormant';
        run.dormantStart = day;
        run.dormantChecks = 0;
        run.dormantResponses = 0;
        effects.push({ type: 'clear_bubbles' });
      } else {
        run.phase = 'confrontation';
        run.confrontationStart = day;
      }
      effects.push(news('母体选择「' + selected.label + '」。人类已经采取的行动保持有效。'));
    }
    record(run, day, 'mother', event.title, selected.label, selected.description);
    run.pending = null;
    return { ok: true, effects: effects };
  }
  function outcome(run, ctx) {
    if (!run || !ctx || rootOutcomeDue(run, ctx)) return null;
    var day = dayOf(ctx);
    if (damage(ctx) >= 100) return { kind: 'loss', id: 'core-destroyed', title: '母体核心被摧毁',
      reason: '人类清剿造成的核心损伤累计达到 ' + damage(ctx).toFixed(1) + ' 点，母体核心无法继续维持，本局结束。',
      evidence: ['累计核心损伤 ' + damage(ctx).toFixed(1) + ' / 100 点',
        '外壳已抵挡 ' + run.blockedStrikes + ' 次打击；剩余 ' + run.shieldCharges + ' 层',
        '人类联合研发 ' + cureText(ctx) + '%；结束于第 ' + Math.floor(day) + ' 天'] };
    if (run.deadline !== null && day >= run.deadline) return { kind: 'loss', id: 'mother-cleared', title: '母体被清除',
      reason: '人类在第 ' + run.deadline + ' 天完成联合清除。母体此前未完成全球覆盖或休眠存续目标，本局结束。',
      evidence: ['人类清除行动始于第 ' + Math.floor(run.clearanceStart) + ' 天，截止第 ' + run.deadline + ' 天',
        '全球覆盖 ' + coverageText(ctx) + ' / 99.95%',
        '联合研发 ' + cureText(ctx) + '%；清除前母体生命 ' + health(ctx).toFixed(1) + '%',
        '核心累计损伤 ' + damage(ctx).toFixed(1) + ' 点；外壳抵挡 ' + run.blockedStrikes + ' 次打击'] };
    if (isDormant(run) && !run.pending && run.dormantChecks >= 2 && run.dormantResponses >= 2
        && day >= dormantEndDay(run) && health(ctx) > 0 && cure(ctx) < 100) {
      return { kind: 'dormant', id: 'mother-dormant', title: '余种未灭',
        reason: '母体承受了两轮休眠期清剿，并连续保存核心 45 天。母体在人类持续清剿下保留了休眠核心，未完成本局全球胜利目标。',
        evidence: dormantEvidence(run, ctx) };
    }
    return null;
  }
  function objective(run, ctx) {
    var day = dayOf(ctx);
    if (isDormant(run)) return { kind: 'dormant', title: '核心休眠存续',
      description: '承受两轮人类清剿并两次选择维持休眠，保存核心连续 45 天。清剿、研发和原定清除日期仍有效。',
      progress: '连续 ' + Math.min(45, Math.floor(dormantDays(run, ctx))) + '/45 天 · 清剿 ' + run.dormantChecks
        + '/2 · 维持休眠 ' + run.dormantResponses + '/2 · 外壳 ' + run.shieldCharges + ' 层', deadline: dormantEndDay(run) };
    if (run.pending && run.pending.kind === 'main' && run.pending.stage === 3) return {
      kind: 'confrontation', title: '人类清除已启动',
      description: '等待母体决定如何应对。人类的最终清除日期已经确定，不会随本次选择改变。',
      progress: '等待母体决定 · 人类清除还剩 ' + Math.max(0, Math.ceil(run.deadline - day)) + ' 天', deadline: run.deadline };
    if (run.phase === 'confrontation') return { kind: 'confrontation', title: '母体继续应战',
      description: '母体继续进化，争取在人类最终清除日期前完成原有全球覆盖目标。人类封控与研发独立执行。',
      progress: '人类清除还剩 ' + Math.max(0, Math.ceil(run.deadline - day)) + ' 天 · 全球覆盖 ' + coverageText(ctx) + ' / 99.95%',
      deadline: run.deadline };
    return { kind: 'planning', title: run.pending ? '母体如何应对' : '人类行动与母体应对',
      description: '封控、研发和清剿由人类自动采取。你只决定母体的外壳、进化安排和休眠准备。',
      progress: '人类行动 ' + run.stage + '/3 · 母体决定 ' + run.choicesMade + '/3 · 外壳 ' + run.shieldCharges + ' 层',
      deadline: nextHumanDay(run, ctx) };
  }
  function view(run, ctx) {
    if (!run) return { pending: null, statusLines: [], history: [], nextDay: null, objective: null };
    ctx = ctx || {};
    var lines = ['人类封控容量 ' + run.capacity + ' 国 · 首轮封控队 ' + run.teamCount + ' 支',
      '母体外壳 ' + run.shieldCharges + ' 层 · 已抵挡 ' + run.blockedStrikes + ' 次 · 核心损伤 ' + damage(ctx).toFixed(1) + ' 点'];
    if (run.researchPace !== null) lines.push('人类联合研发效率 ×' + run.researchPace.toFixed(2) + ' · 研发进度 ' + cureText(ctx) + '%');
    if (run.storyClosedIds.length) {
      var expiryGroups = {};
      run.storyClosedIds.forEach(function (id) {
        var until = run.closureUntil[id];
        expiryGroups[until] = (expiryGroups[until] || 0) + 1;
      });
      lines.push('人类临时联合隔离：' + Object.keys(expiryGroups).sort(function (a, b) { return Number(a) - Number(b); })
        .map(function (until) { return expiryGroups[until] + ' 国至第 ' + until + ' 天'; }).join('；') + '。到期仅撤出联合队伍，各国常规封锁仍有效。');
    }
    if (run.lastHumanAction) lines.push('最近人类行动：' + run.lastHumanAction);
    if (!isDormant(run)) {
      ['sym', 'abi'].forEach(function (category) {
        var lock = evolutionLock(run, ctx, category);
        if (lock) lines.push(lock);
      });
    }
    if (run.stage < 2) lines.push('已知首次核心清剿强度 ' + run.strikeDamage[0] + ' 点，外壳可抵挡一次');
    if (isDormant(run)) {
      lines.push('休眠期间停止主动进化、突变、气泡拾取和被动 DNA');
      if (run.dormantChecks < 2) lines.push('下一轮人类清剿：第 '
        + Math.ceil(run.dormantStart + STRIKE_DAYS[run.dormantChecks]) + ' 天，'
        + run.strikeDamage[run.dormantChecks + 1] + ' 点核心打击');
    } else if (run.dormantPrepared && !run.awakened) {
      lines.push('已完成休眠准备；正式休眠需母体 2 级、生命至少 25%');
      lines.push('休眠期人类两轮清剿强度：' + run.strikeDamage[1] + '、' + run.strikeDamage[2] + ' 点');
    }
    if (run.deadline !== null) lines.push('人类最终清除：第 ' + run.deadline + ' 天。母体选择不能取消人类措施或延长期限；临时隔离按人类调度期结束。');
    if (run.awakened) lines.push('母体已主动苏醒，本局不能再次进入休眠');
    if (run.stage === 2) lines.push('研发达到 55% 且距第二轮人类行动满 25 天，联合清除可提前启动');
    return { pending: ctx.over ? null : pendingView(run, ctx), statusLines: lines,
      history: run.history.map(function (entry) { return Object.assign({}, entry); }),
      nextDay: ctx.over || run.pending || run.phase !== 'planning' ? null : nextHumanDay(run, ctx), objective: objective(run, ctx) };
  }
  function ending(run, ctx) {
    ctx = ctx || {};
    var evidence = uniqueEvidence(ctx.outcomeEvidence);
    if (!run) return { title: '因果回顾', summary: '', history: [], evidence: evidence };
    var summary = '人类自行执行了 ' + run.stage + ' 轮行动；母体作出 ' + run.choicesMade + ' 次主线应对。';
    if (run.firstChoice === 'guard_core') summary += '母体优先加固外壳，暂缓症状进化。';
    else if (run.firstChoice === 'keep_evolving') summary += '母体保留进化节奏，没有建立首轮外壳。';
    if (run.secondChoice === 'prepare_dormancy') summary += '随后准备休眠并补充外壳。';
    else if (run.secondChoice === 'stay_active') summary += '随后维持活跃，放弃休眠准备。';
    if (run.dormantStart !== null) {
      if (run.dormantEndedAt !== null) {
        summary += '第 ' + Math.floor(run.dormantEndedAt) + ' 天主动苏醒，人类清除日期保持不变。';
        evidence = evidence.concat(['苏醒时记录 · 第 ' + Math.floor(run.dormantEndedAt) + ' 天'], run.dormantEndEvidence || []);
      } else evidence = evidence.concat(dormantEvidence(run, ctx));
    }
    if (ctx.resultKind === 'dormant') summary += '母体在人类持续清剿下保留了休眠核心，未完成本局全球胜利目标。';
    if (run.deadline !== null) evidence.push('人类最终清除日期第 ' + run.deadline + ' 天，由人类行动确定');
    return { title: '因果回顾', summary: summary,
      history: run.history.map(function (entry) { return Object.assign({}, entry); }), evidence: uniqueEvidence(evidence) };
  }

  root.GameStrategy = { createRun: createRun, advance: advance, choose: choose, view: view, ending: ending,
    outcome: outcome, isDormant: isDormant, evolutionLock: evolutionLock, mutationAllowed: mutationAllowed };
})(typeof globalThis !== 'undefined' ? globalThis : this);
