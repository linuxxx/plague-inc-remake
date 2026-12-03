/* 章节目标只读取本局进度，奖励由游戏界面统一发放。 */
(function () {
  'use strict';

  const STORAGE_PREFIX = 'plague-inc-campaign-ending:';
  const MIN_CHAPTER_GAP = 3;
  const SECOND_CHAPTER_EARLIEST_DAY = 24;
  const SECOND_CHAPTER_FALLBACK_DAY = 48;
  const SECOND_CHAPTER_ACTIONS = {
    sprint: { action: 'purchase', target: 1, label: '付费进化' },
    reserve: { action: 'bubble', target: 4, label: '金色气泡' }
  };
  const PREPARATION_EARLIEST_DAY = 60;
  const PREPARATION_SPRINT_DAY = 50;
  const PREPARATION_LEVEL = 3;
  const PREPARATION_FALLBACK_DAY = 90;
  const PREPARATION_DAYS = 20;
  const FINALE_DAYS = 30;
  const OBJECTIVE_REWARD = 2;
  const RESERVE_POINTS = 8;
  const VOUCHER_DISCOUNT = 2;
  const TITLES = ['预警', '分岔', '筹备', '收官'];

  const DIALOGS = {
    start: {
      id: 'opening', title: '手边的补给', text: '是现在拿到基因点数，还是留一张补给券给后面？',
      options: [
        { id: 'sprint', title: '立即领取', description: '立即获得 3 点。再完成一次付费进化，可提前开始第二章。', route: 'sprint', reward: 3 },
        { id: 'reserve', title: '封存补给', description: '获得储备券。再收集 4 枚金色气泡，可提前开始第二章，选择兑换或留券。', route: 'reserve', voucher: 'held' }
      ]
    },
    sprint: {
      id: 'sprint-plan', title: '抢先计划', text: '接下一个进化目标，或先领一笔小补给。',
      options: [
        { id: 'sprint-task', title: '接下进化目标', description: `18 个游戏日内完成 2 次付费进化可获得 2 点，最早第 ${PREPARATION_SPRINT_DAY} 天开始筹备。`, objective: { action: 'purchase', target: 2, days: 18 } },
        { id: 'sprint-cash', title: '现在领取', description: '立即获得 1 点，本章直接完成。', reward: 1 }
      ]
    },
    reserve: {
      id: 'reserve-plan', title: '兑现时机', text: '现在可以兑现上一章的储备券，也可以留到收官，降低储备路线的点数要求。',
      options: [
        { id: 'reserve-redeem', title: '兑换储备券', description: `立即获得 5 点。16 天内再进化 1 次，最早第 ${PREPARATION_SPRINT_DAY} 天开始筹备。`, voucher: 'spent', reward: 5, objective: { action: 'purchase', target: 1, days: 16, reward: 0 } },
        { id: 'reserve-hold', title: '继续保留', description: `18 天内收集 3 个金泡，最早第 ${PREPARATION_SPRINT_DAY} 天开始筹备。持券时储备收官少留 ${VOUCHER_DISCOUNT} 点。`, voucher: 'held', objective: { action: 'bubble', target: 3, days: 18, reward: 0 } }
      ]
    },
    preparation: {
      id: 'preparation', title: '选一条筹备路线', text: '筹备达标可获得 2 点，并降低同一路线的收官要求。即使筹备到期，也能进入收官。',
      options: [
        { id: 'prep-evolve', title: '筹备进化', description: `在 ${PREPARATION_DAYS} 个游戏日内完成 1 次付费进化。达标后，收官进化路线少做 1 次付费进化。`, objective: { action: 'purchase', target: 1, days: PREPARATION_DAYS } },
        { id: 'prep-gather', title: '筹备储备', description: `在 ${PREPARATION_DAYS} 个游戏日内收集 3 枚新的金色气泡。达标后，收官储备路线少收 1 枚金色气泡。`, objective: { action: 'bubble', target: 3, days: PREPARATION_DAYS } }
      ]
    }
  };

  function finaleDialog() {
    const evolve = { action: 'purchase', target: run.prepared === 'purchase' ? 2 : 3, goldTarget: 1, days: FINALE_DAYS };
    const voucherDiscount = run.voucher === 'held' ? VOUCHER_DISCOUNT : 0;
    const reserve = { action: 'bubble', target: run.prepared === 'bubble' ? 2 : 3, days: FINALE_DAYS, points: RESERVE_POINTS - voucherDiscount };
    const preparationNote = run.prepared === 'purchase' ? '筹备达标，进化目标少做 1 次。'
      : run.prepared === 'bubble' ? '筹备达标，储备目标少收 1 枚金泡。' : '筹备到期，沿用基本任务量。';
    const voucherNote = voucherDiscount ? `持券使储备余额要求降低 ${voucherDiscount} 点。` : '';
    return {
      id: 'campaign-finale', title: '选定收官目标', text: preparationNote + voucherNote + '达标即胜，逾期失败。原有胜负条件也可提前结算。',
      options: [
        { id: 'final-evolve', title: '进化收官', description: `在 ${evolve.days} 个游戏日内进行 ${evolve.target} 次新的付费进化，并收集 ${evolve.goldTarget} 枚金色气泡。达标解锁「抢先一步」。`, objective: evolve },
        { id: 'final-stockpile', title: '储备收官', description: `在 ${reserve.days} 个游戏日内收集 ${reserve.target} 枚新的金色气泡，同时保有至少 ${reserve.points} 点余额。达标解锁「有备而来」。`, objective: reserve }
      ]
    };
  }

  const ENDINGS = [
    { id: 'sprint-win', title: '抢先一步', description: '你在期限内完成了收官的付费进化目标，赢下了关卡。' },
    { id: 'reserve-win', title: '有备而来', description: '你收集到了收官所需的气泡，也保住了点数储备，赢下了关卡。' },
    { id: 'regular-win', title: '险胜收尾', description: '几次取舍过后，你把这一局稳稳收了下来。' },
    { id: 'loss', title: '功亏一篑', description: '这一轮在终点前结束。你的选择已记在本局的章节记录里。' }
  ];
  const [sprintWin, reserveWin, regularWin, loss] = ENDINGS;
  const unlocked = new Set();
  let run = null;
  let view = null;
  let revision = 0;

  function readUnlocked() {
    try {
      ENDINGS.forEach(function (ending) {
        if (window.localStorage.getItem(STORAGE_PREFIX + ending.id) === '1') unlocked.add(ending.id);
      });
    } catch (error) {
      // 存储不可用时，本次打开的页面仍保留已解锁的结局。
    }
  }

  function unlock(ending) {
    unlocked.add(ending.id);
    try {
      window.localStorage.setItem(STORAGE_PREFIX + ending.id, '1');
    } catch (error) {
      // 结局已经记在当前页面的解锁列表里。
    }
  }

  function nextDialog(snapshot, day) {
    const decisions = run.history.length;
    if (decisions === 0) {
      return run.gold >= 3 || day >= 18 ? DIALOGS.start : null;
    }
    if (decisions === 3 && !run.objective) return finaleDialog();
    if (day < run.lastChoiceDay + MIN_CHAPTER_GAP) return null;
    if (decisions === 1) {
      const ready = day >= SECOND_CHAPTER_EARLIEST_DAY && run.secondProgress >= SECOND_CHAPTER_ACTIONS[run.route].target;
      return ready || day >= SECOND_CHAPTER_FALLBACK_DAY ? DIALOGS[run.route] : null;
    }
    if (decisions !== 2 || run.objective) return null;
    const readyForPreparation = (day >= PREPARATION_SPRINT_DAY && run.objectiveStatus === 'complete')
      || (day >= PREPARATION_EARLIEST_DAY && snapshot.level >= PREPARATION_LEVEL);
    return readyForPreparation || day >= PREPARATION_FALLBACK_DAY ? DIALOGS.preparation : null;
  }

  function objectiveProgress(objective, snapshot) {
    const progress = objective.action === 'purchase'
      ? `付费进化 ${objective.count}/${objective.target} 次`
      : `金色气泡 ${objective.count}/${objective.target} 枚`;
    if (objective.goldTarget) return progress + ` · 金泡 ${objective.gold}/${objective.goldTarget}`;
    if (!objective.points) return progress;
    return progress + `，余额 ${Math.min(snapshot.points, objective.points)}/${objective.points} 点`;
  }

  function trackObjective(snapshot, day, action) {
    const objective = run.objective;
    if (!objective) return 0;
    const expired = day > objective.deadline;
    if (!expired) {
      if (action === objective.action && objective.count < objective.target) objective.count++;
      if (action === 'bubble' && objective.gold < objective.goldTarget) objective.gold++;
      if (objective.count < objective.target || objective.gold < objective.goldTarget || (objective.points && snapshot.points < objective.points)) return 0;
    }
    run.objective = null;
    run.objectiveStatus = expired ? 'expired' : 'complete';
    if (run.chapter === 4) {
      run.settlement = Object.freeze(expired
        ? { won: false, title: '收官目标未达成', reason: `第 ${objective.deadline} 天结束时未达标。${objectiveProgress(objective, snapshot)}。` }
        : { won: true, title: '关卡目标达成', reason: `你按时完成了${objective.action === 'purchase' ? '进化' : '储备'}收官目标，赢下了这一局。` });
      return 0;
    }
    if (expired) return 0;
    if (run.chapter === 3) run.prepared = objective.action;
    return objective.reward ?? OBJECTIVE_REWARD;
  }

  function goalText(snapshot) {
    if (run.ending) return '本轮章节已结算。';
    if (run.settlement) return run.settlement.reason;
    if (run.dialog) return '请完成本章选择。';
    if (run.objective) {
      const objective = run.objective;
      const remaining = objective.deadline - Math.floor(snapshot.day);
      return `${remaining > 0 ? '剩 ' + remaining + ' 天' : '今天截止'} · ${objectiveProgress(objective, snapshot)}`;
    }
    if (run.history.length === 0) return '收集 3 枚金色气泡（' + run.gold + '/3），或推进到第 18 天。';
    if (run.history.length === 1) {
      const task = SECOND_CHAPTER_ACTIONS[run.route];
      if (run.secondProgress >= task.target) return `目标已达成，第 ${SECOND_CHAPTER_EARLIEST_DAY} 天开启第二章。`;
      return `${task.label} ${run.secondProgress}/${task.target} · 达标后第 ${SECOND_CHAPTER_EARLIEST_DAY} 天起开启第二章，最迟第 ${SECOND_CHAPTER_FALLBACK_DAY} 天。`;
    }
    if (run.history.length === 2) {
      const nextChapter = `第 ${PREPARATION_EARLIEST_DAY} 天起，母体升至 ${PREPARATION_LEVEL} 级可开始筹备，最迟第 ${PREPARATION_FALLBACK_DAY} 天开启。`;
      if (run.objectiveStatus === 'complete') {
        const result = run.route === 'sprint' ? `已获得 ${OBJECTIVE_REWARD} 点。` : '';
        return `本章目标达标。${result}第 ${PREPARATION_SPRINT_DAY} 天起可开始筹备。`;
      }
      if (run.objectiveStatus === 'expired') return '本章目标已到期。' + nextChapter;
      if (run.voucher === 'held') return '储备券已保留。' + nextChapter;
      return nextChapter;
    }
    return '进入收官阶段。';
  }

  function publish(snapshot) {
    const goal = goalText(snapshot);
    const dialog = run.dialog;
    const dialogId = dialog && dialog.id;
    if (view && view.chapter === run.chapter && view.goal === goal && view.ending === run.ending
      && view.history.length === run.history.length && (view.dialog && view.dialog.id) === dialogId) return;
    view = {
      revision: ++revision,
      chapter: run.chapter,
      title: TITLES[run.chapter - 1],
      goal: goal,
      history: run.history.slice(),
      dialog: dialog && {
        id: dialog.id, title: dialog.title, text: dialog.text,
        options: dialog.options.map(function ({ id, title, description }) { return { id, title, description }; })
      },
      ending: run.ending,
      endings: ENDINGS.map(function (ending) {
        return { id: ending.id, title: ending.title, unlocked: unlocked.has(ending.id) };
      })
    };
  }

  function start(snapshot) {
    readUnlocked();
    run = {
      chapter: 1, lastChoiceDay: 0, gold: 0, secondProgress:0, history: [], route: null, voucher: null,
      objective: null, objectiveStatus: null, prepared: null, finale: null, settlement: null, dialog: null, ending: null
    };
    view = null;
    publish(snapshot);
  }

  function update(snapshot, action) {
    if (!run || run.ending || run.settlement || run.dialog) return 0;
    const day = Math.floor(snapshot.day);
    if (run.history.length === 0 && action === 'bubble') run.gold++;
    if (run.history.length === 1) {
      const task = SECOND_CHAPTER_ACTIONS[run.route];
      if (action === task.action && run.secondProgress < task.target) run.secondProgress++;
    }
    const reward = trackObjective(snapshot, day, action);
    const dialog = run.settlement ? null : nextDialog(snapshot, day);
    if (dialog) {
      run.chapter = run.history.length + 1;
      run.dialog = dialog;
    }
    publish(snapshot);
    return reward;
  }

  function choose(optionId, snapshot) {
    if (!run || run.ending || !run.dialog) return 0;
    const option = run.dialog.options.find(function (candidate) { return candidate.id === optionId; });
    if (!option) return 0;
    run.lastChoiceDay = Math.floor(snapshot.day);
    run.history.push({ title: run.dialog.title, choice: option.title });
    run.dialog = null;
    if (option.route) run.route = option.route;
    if (option.voucher) run.voucher = option.voucher;
    if (option.objective) {
      const objective = option.objective;
      run.objective = { ...objective, count: 0, gold: 0, goldTarget: objective.goldTarget || 0, deadline: run.lastChoiceDay + objective.days };
      run.objectiveStatus = null;
      if (run.chapter === 4) run.finale = objective.action;
    }
    publish(snapshot);
    return option.reward || 0;
  }

  function end(won, snapshot) {
    if (!run || run.ending) return;
    let ending = won ? regularWin : loss;
    if (won && run.settlement && run.settlement.won) ending = run.finale === 'purchase' ? sprintWin : reserveWin;
    run.dialog = null;
    run.ending = ending;
    unlock(ending);
    publish(snapshot);
  }

  window.GameCampaign = {
    start: start,
    update: update,
    choose: choose,
    end: end,
    getView: function () { return view; },
    getSettlement: function () { return run ? run.settlement : null; },
    isChoosing: function () { return Boolean(run && run.dialog); }
  };
})();
