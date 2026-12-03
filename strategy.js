/* 每局资源选择。只处理点数、价格、期限与路线记录。 */
(function (root) {
  'use strict';

  var CATEGORY = { tra: '传播', sym: '症状', abi: '能力' };
  var EPSILON = 1e-9;

  function amount(value) { return Number.isFinite(value) ? Math.max(0, value) : 0; }
  function dayOf(ctx) { return amount(ctx && ctx.day); }
  function show(value) {
    if (value > 0 && value < 0.05) return '不足0.1';
    return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, '');
  }
  function futureDay(value) { return Math.ceil(value); }
  function news(text) { return { type: 'news', text: text }; }
  function points(value, growth) { return { type: 'dna', amount: value, countGrowth: growth !== false }; }
  function randomInt(rng, size) {
    var draw = Number(rng());
    return Math.floor(Math.max(0, Math.min(1 - Number.EPSILON, Number.isFinite(draw) ? draw : 0)) * size);
  }

  function createRun(rng) {
    rng = typeof rng === 'function' ? rng : Math.random;
    var categories = ['tra', 'sym', 'abi'];
    for (var i = categories.length - 1; i > 0; i--) {
      var index = randomInt(rng, i + 1), previous = categories[i];
      categories[i] = categories[index]; categories[index] = previous;
    }
    return {
      stage: 0, pending: null,
      focusCategory: categories[0], secondCategory: categories[1],
      decisionDays: [18 + randomInt(rng, 8), 95 + randomInt(rng, 20), 220 + randomInt(rng, 35)],
      lastChoiceDay: null, branch: null, finalChoice: null,
      purchases: { tra: 0, sym: 0, abi: 0 }, focusPurchases: 0, focusDeadline: null,
      modifiers: [], schedule: [], history: [], debt: 0, repaid: 0,
      nextEntry: 1, settledGrants: 0, settledLoans: 0
    };
  }

  function active(modifier, day) {
    return modifier.uses !== 0 && (modifier.untilDay === null || day < modifier.untilDay);
  }
  function applies(modifier, category) {
    return modifier.category === '*' || (modifier.except ? modifier.category !== category : modifier.category === category);
  }
  function price(run, category, base, day) {
    var result = Number.isFinite(base) ? Math.round(base) : 1;
    if (run) run.modifiers.forEach(function (modifier) {
      if (active(modifier, day) && applies(modifier, category)) result += modifier.delta;
    });
    return Math.max(1, Math.round(result));
  }
  function priceHint(run, category, day) {
    if (!run) return '';
    var change = 0;
    run.modifiers.forEach(function (modifier) {
      if (active(modifier, day) && applies(modifier, category)) change += modifier.delta;
    });
    return change ? '策略价格 ' + (change > 0 ? '+' : '−') + Math.abs(change) : '';
  }
  function modifier(run, category, delta, uses, untilDay, label, except) {
    run.modifiers.push({ category: category, delta: delta, uses: uses, untilDay: untilDay === null ? null : Math.ceil(untilDay),
      label: label, except: !!except });
  }
  function schedule(run, kind, value, dueDay, label, growth) {
    run.schedule.push({ id: run.nextEntry++, kind: kind, amount: value, dueDay: Math.ceil(dueDay),
      label: label, countGrowth: growth !== false, settled: false });
  }
  function collect(run, value) {
    value = amount(value);
    if (!run) return { received: value, repaid: 0 };
    var repaid = Math.min(value, amount(run.debt));
    run.debt -= repaid;
    if (run.debt < EPSILON) run.debt = 0;
    run.repaid += repaid;
    return { received: value - repaid, repaid: repaid };
  }
  function nextDay(run) {
    if (!run || run.stage >= 3) return null;
    return Math.ceil(Math.max(run.decisionDays[run.stage], run.lastChoiceDay === null ? 0 : run.lastChoiceDay + 30));
  }

  function option(id, label, description, cost, ctx, extraReason) {
    var reason = extraReason || (amount(ctx.dna) + EPSILON < cost ? '还缺 ' + show(cost - amount(ctx.dna)) + ' 点' : '');
    return { id: id, label: label, description: description, cost: cost,
      disabled: !!reason, disabledReason: reason };
  }
  function pendingView(run, ctx) {
    if (!run.pending) return null;
    var day = dayOf(ctx), focus = CATEGORY[run.focusCategory], second = CATEGORY[run.secondCategory];
    var event = { id: run.pending.id, title: '', description: '', options: [] };
    if (run.pending.stage === 1) {
      event.title = '发展路线';
      event.description = '本局的专项机会落在「' + focus + '」。现在选择资源安排，中期会据此出现不同事件。';
      event.options = [
        option('focus', '专注' + focus, '至第 ' + futureDay(day + 65) + ' 天：' + focus + '下 3 次购买各减 2 点，其他类别每次加 1 点。期限内完成 3 次' + focus + '购买，可在中期验收。', 0, ctx),
        option('reserve', '保留周转', '现在获得 2 点，第 ' + futureDay(day + 18) + ' 天再到账 4 点。中期可选择投资储备或保留现金。', 0, ctx),
        option('advance', '预支资源', '现在预支 7 点，不计母体成长。第 ' + futureDay(day + 35) + ' 天归还 5 点；不足部分由之后的收入自动偿还。', 0, ctx)
      ];
    } else if (run.pending.stage === 2) {
      if (run.branch === 'focus') {
        if (run.focusPurchases >= 3) {
          event.title = '专项验收';
          event.description = '你在期限内完成了 ' + run.focusPurchases + ' 次' + focus + '购买。可以兑现成果，也可以把预算转向「' + second + '」。';
          event.options = [
            option('cashout', '兑现成果', '立即获得 7 点，可以自由安排下一步。', 0, ctx),
            option('bridge', '跨项整合', '现在获得 2 点；至第 ' + futureDay(day + 45) + ' 天，' + second + '下 2 次购买各减 3 点。', 0, ctx)
          ];
        } else {
          event.title = '计划调整';
          event.description = '原专项期限内完成 ' + run.focusPurchases + '/3 次' + focus + '购买，未取得验收奖励。你仍可追加预算或转换方向。';
          event.options = [
            option('recommit', '追加预算', '现在支付 3 点；至第 ' + futureDay(day + 45) + ' 天，' + focus + '下 2 次购买各减 3 点。', 3, ctx),
            option('pivot', '转换方向', '现在获得 3 点；至第 ' + futureDay(day + 45) + ' 天，下一次' + second + '购买减 1 点。', 0, ctx)
          ];
        }
      } else if (run.branch === 'reserve') {
        event.title = '预算配置';
        event.description = '你保留了周转路线。现在可以承担一段等待，或把点数留在手边。';
        event.options = [
          option('invest', '投资储备', '现在支付 5 点，第 ' + futureDay(day + 25) + ' 天获得 10 点。等待期间这 5 点无法使用。', 5, ctx),
          option('liquid', '保持流动', '立即获得 3 点，可以马上使用。', 0, ctx)
        ];
      } else {
        event.title = '偿付安排';
        var openLoan = run.debt > EPSILON || run.schedule.some(function (entry) { return entry.kind === 'repayment' && !entry.settled; });
        event.description = run.debt > EPSILON ? '之前的预支仍有 ' + show(run.debt) + ' 点待偿还。新收入会先用于清账。' : '第一笔预支已到核对阶段，可以稳住预算，也可以承担一笔更大的后续支出。';
        event.options = [
          option('stabilize', '稳住预算', '立即获得 4 点；如仍有欠款，先用于还款。', 0, ctx),
          option('reborrow', '再次预支', '现在预支 10 点，不计母体成长。第 ' + futureDay(day + 40) + ' 天归还 12 点；不足部分由之后的收入自动偿还。', 0, ctx, openLoan ? '先结清上一笔预支' : '')
        ];
      }
    } else {
      event.title = '收官选择';
      event.description = '局势已经展开。根据当前点数和剩余时间，决定最后一笔资源如何使用。';
      event.options = [
        option('all_in', '全力投入', '立即获得 5 点；之后 4 次购买每次多花 1 点，直到用完或本局结束。', 0, ctx),
        option('precise', '精确调整', '至第 ' + futureDay(day + 35) + ' 天，下一次' + second + '购买减 5 点，其他类别每次加 2 点。', 0, ctx),
        option('patient', '积蓄余力', '现在不领取点数，第 ' + futureDay(day + 35) + ' 天获得 9 点。若本局提前结束，这笔奖励不会到账。', 0, ctx)
      ];
    }
    return event;
  }

  function advance(run, ctx) {
    if (!run || !ctx || ctx.over) return [];
    var day = dayOf(ctx), effects = [], available = amount(ctx.dna);
    var due = run.schedule.filter(function (entry) { return !entry.settled && day >= entry.dueDay; });
    // 同一模拟步先偿还到期预支，再兑现奖励；奖励仍经 collect 清理欠款。
    due.filter(function (entry) { return entry.kind === 'repayment'; }).forEach(function (entry) {
      entry.settled = true;
      var paid = Math.min(available, entry.amount), outstanding = entry.amount - paid;
      available -= paid;
      run.debt += outstanding;
      run.repaid += paid;
      run.settledLoans++;
      if (paid > 0) effects.push(points(-paid, false));
      effects.push(news(entry.label + '到期：已偿还 ' + show(paid) + ' 点'
        + (outstanding > EPSILON ? '，剩余 ' + show(outstanding) + ' 点由后续收入自动偿还。' : '，本笔已结清。')));
    });
    due.filter(function (entry) { return entry.kind === 'grant'; }).forEach(function (entry) {
      entry.settled = true;
      run.settledGrants += entry.amount;
      effects.push(points(entry.amount, entry.countGrowth));
      effects.push(news(entry.label + '到期，' + entry.amount + ' 点奖励已结算' + (run.debt > EPSILON ? '，收入优先用于偿还欠款。' : '。')));
    });
    var next = nextDay(run);
    if (!ctx.settleOnly && !run.pending && next !== null && day >= next) {
      run.pending = { id: 'strategy-stage-' + (run.stage + 1), stage: run.stage + 1, appearedAt: day };
      effects.push(news('新的资源决策已出现，时间暂停，等待你的选择。'));
    }
    return effects;
  }

  function choose(run, optionId, ctx) {
    if (!run || !ctx || ctx.over || !run.pending) return { ok: false, effects: [] };
    var event = pendingView(run, ctx);
    var selected = event.options.find(function (item) { return item.id === optionId; });
    if (!selected || selected.disabled) return { ok: false, effects: [] };
    var day = dayOf(ctx), effects = [];
    if (selected.cost) effects.push(points(-selected.cost, false));
    if (run.pending.stage === 1) {
      run.branch = optionId;
      if (optionId === 'focus') {
        run.focusDeadline = Math.ceil(day + 65);
        modifier(run, run.focusCategory, -2, 3, day + 65, '专项优惠');
        modifier(run, run.focusCategory, 1, null, day + 65, '专项转向成本', true);
      } else if (optionId === 'reserve') {
        effects.push(points(2));
        schedule(run, 'grant', 4, day + 18, '周转储备');
      } else {
        effects.push(points(7, false));
        schedule(run, 'repayment', 5, day + 35, '首笔预支', false);
      }
    } else if (run.pending.stage === 2) {
      if (optionId === 'cashout') effects.push(points(7));
      if (optionId === 'bridge') {
        effects.push(points(2));
        modifier(run, run.secondCategory, -3, 2, day + 45, '跨项优惠');
      }
      if (optionId === 'recommit') modifier(run, run.focusCategory, -3, 2, day + 45, '追加预算优惠');
      if (optionId === 'pivot') {
        effects.push(points(3));
        modifier(run, run.secondCategory, -1, 1, day + 45, '转向优惠');
      }
      if (optionId === 'invest') schedule(run, 'grant', 10, day + 25, '投资储备');
      if (optionId === 'liquid') effects.push(points(3));
      if (optionId === 'stabilize') effects.push(points(4));
      if (optionId === 'reborrow') {
        effects.push(points(10, false));
        schedule(run, 'repayment', 12, day + 40, '第二笔预支', false);
      }
    } else {
      run.finalChoice = optionId;
      if (optionId === 'all_in') {
        effects.push(points(5));
        modifier(run, '*', 1, 4, null, '收官投入成本');
      } else if (optionId === 'precise') {
        modifier(run, run.secondCategory, -5, 1, day + 35, '精确调整优惠');
        modifier(run, run.secondCategory, 2, null, day + 35, '精确调整转向成本', true);
      } else schedule(run, 'grant', 9, day + 35, '收官储备');
    }
    run.history.push({ day: Math.floor(day), title: event.title, choice: selected.label, effect: selected.description });
    run.stage = run.pending.stage;
    run.lastChoiceDay = day;
    run.pending = null;
    effects.push(news('资源决策：选择「' + selected.label + '」。' + selected.description));
    return { ok: true, effects: effects };
  }

  function purchase(run, category, day) {
    if (!run || !Object.prototype.hasOwnProperty.call(CATEGORY, category)) return [];
    run.purchases[category]++;
    if (run.branch === 'focus' && category === run.focusCategory && day < run.focusDeadline) run.focusPurchases++;
    run.modifiers.forEach(function (entry) {
      if (active(entry, day) && applies(entry, category) && entry.uses !== null) entry.uses = Math.max(0, entry.uses - 1);
    });
    return [];
  }

  function statusLines(run, ctx) {
    var day = dayOf(ctx), lines = [];
    if (run.branch === 'focus' && run.stage < 2) lines.push(CATEGORY[run.focusCategory] + '专项 '
      + Math.min(3, run.focusPurchases) + '/3 · ' + (day < run.focusDeadline ? '第 ' + futureDay(run.focusDeadline) + ' 天截止' : '期限已到'));
    run.modifiers.forEach(function (entry) {
      if (!active(entry, day)) return;
      var target = entry.category === '*' ? '所有类别' : (entry.except ? '其他类别' : CATEGORY[entry.category]);
      lines.push(entry.label + '：' + target + (entry.delta > 0 ? ' +' : ' −') + Math.abs(entry.delta) + ' 点'
        + (entry.uses !== null ? ' · 剩 ' + entry.uses + ' 次' : '')
        + (entry.untilDay !== null ? ' · 第 ' + futureDay(entry.untilDay) + ' 天截止' : ''));
    });
    run.schedule.forEach(function (entry) {
      if (entry.settled) return;
      lines.push('第 ' + futureDay(entry.dueDay) + ' 天' + (entry.kind === 'repayment' ? '需还 ' : '到账 ') + entry.amount + ' 点 · ' + entry.label);
    });
    if (run.debt > EPSILON) lines.push('到期欠款 ' + show(run.debt) + ' 点 · 后续收入先还款');
    if (!lines.length) lines.push(run.stage ? '当前无额外价格调整或待结算点数' : '等待第一次资源决策');
    return lines;
  }
  function view(run, ctx) {
    if (!run) return { pending: null, statusLines: [], history: [], nextDay: null };
    return { pending: ctx && ctx.over ? null : pendingView(run, ctx || {}), statusLines: statusLines(run, ctx || {}),
      history: run.history.map(function (entry) { return Object.assign({}, entry); }), nextDay: nextDay(run) };
  }
  function ending(run, ctx) {
    if (!run || !run.history.length) return { title: '未及抉择', summary: '本局在首次资源决策前结束。', history: [] };
    ctx = ctx || {};
    var waiting = run.schedule.filter(function (entry) { return !entry.settled && entry.kind === 'grant'; })
      .reduce(function (total, entry) { return total + entry.amount; }, 0);
    var unpaid = run.debt + run.schedule.filter(function (entry) { return !entry.settled && entry.kind === 'repayment'; })
      .reduce(function (total, entry) { return total + entry.amount; }, 0);
    var style = run.finalChoice || run.branch;
    var title;
    if (ctx.win) title = style === 'precise' || style === 'focus' ? '专精突破'
      : style === 'patient' || style === 'reserve' ? '稳健扩张' : '倾力突破';
    else title = waiting ? '储备未及兑现' : unpaid > EPSILON ? '尚有待偿预算'
      : style === 'precise' || style === 'focus' ? '专精受阻'
      : style === 'patient' || style === 'reserve' ? '蓄势未成' : '倾力之后';
    var choices = run.history.map(function (entry) { return '「' + entry.choice + '」'; }).join(' → ');
    var details = ['本局路线：' + choices + '。', '结束时可用点数 ' + show(amount(ctx.dna)) + '。'];
    if (waiting) details.push('还有 ' + waiting + ' 点延迟奖励未到兑现日。');
    if (unpaid > EPSILON) details.push('尚有 ' + show(unpaid) + ' 点预支未偿还，后续收入原本将优先用于清账。');
    if (run.branch === 'focus') details.push('专项期限内完成 ' + run.focusPurchases + ' 次' + CATEGORY[run.focusCategory] + '购买。');
    return { title: title, summary: details.join(''), history: run.history.map(function (entry) { return Object.assign({}, entry); }) };
  }

  root.GameStrategy = { createRun: createRun, advance: advance, choose: choose, price: price, priceHint: priceHint,
    purchase: purchase, collect: collect, view: view, ending: ending };
})(typeof globalThis !== 'undefined' ? globalThis : this);
