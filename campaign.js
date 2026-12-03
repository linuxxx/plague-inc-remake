/* 章节目标只读取本局进度，奖励由游戏界面统一发放。 */
(function () {
  'use strict';

  const STORAGE_PREFIX = 'plague-inc-campaign-ending:';
  const MIN_CHAPTER_GAP = 3;
  const SECOND_CHAPTER_DAY = 55;
  const THIRD_CHAPTER_DAY = 220;
  const RESERVE_GOAL = 8;
  const TITLES = ['预警', '分岔', '终局'];

  const DIALOGS = {
    start: {
      id: 'opening', title: '手边的补给', text: '是现在拿到基因点数，还是留一张补给券给后面？',
      options: [
        { id: 'sprint', title: '立即领取', description: '立即获得 3 点基因点数，下一章会出现进化任务。', route: 'sprint', reward: 3 },
        { id: 'reserve', title: '封存补给', description: '获得一张储备券，下一章可以兑换 5 点，也能留到终局。', route: 'reserve', voucher: 'held' }
      ]
    },
    sprint: {
      id: 'sprint-plan', title: '抢先计划', text: '接下一个进化目标，或先领一笔小补给。',
      options: [
        { id: 'sprint-task', title: '接下进化目标', description: '18 个游戏日内完成 2 次付费进化，达标后获得 2 点。', upgrades: 2, days: 18 },
        { id: 'sprint-cash', title: '现在领取', description: '立即获得 1 点，本章直接完成。', reward: 1 }
      ]
    },
    reserve: {
      id: 'reserve-plan', title: '兑现时机', text: '现在可以兑现上一章的储备券，也可以把它留给最后一次决定。',
      options: [
        { id: 'reserve-redeem', title: '兑换储备券', description: '消耗储备券，立即获得 5 点。', voucher: 'spent', reward: 5 },
        { id: 'reserve-hold', title: '继续保留', description: '将储备券留到第三章，届时可以再决定如何使用。', voucher: 'held' }
      ]
    },
    finalSprint: {
      id: 'sprint-finale', title: '最后一次冲刺', text: '还有一次完成进化目标的机会，也可以先领眼前的补给。',
      options: [
        { id: 'final-sprint', title: '再进化一次', description: '12 个游戏日内完成 1 次付费进化，奖励 2 点。达标后赢下本局可解锁「抢先一步」。', upgrades: 1, days: 12, finale: 'upgrade' },
        { id: 'final-cash', title: '领取小奖励', description: '立即获得 1 点，按本局结果结算。', reward: 1 }
      ]
    },
    finalVoucher: {
      id: 'voucher-finale', title: '手里的储备券', text: '你可以现在兑换储备券，也可以带着它进入结算。',
      options: [
        { id: 'final-redeem', title: '立即兑换', description: '消耗储备券，立即获得 5 点。', voucher: 'spent', reward: 5 },
        { id: 'final-hold', title: '把券留到底', description: '保留储备券。带着它赢下本局可解锁「有备而来」。', finale: 'voucher' }
      ]
    },
    finalReserve: {
      id: 'reserve-finale', title: '最后一笔补给', text: '储备券已经兑过了。你可以领一笔补给，或用手上的余额完成储备目标。',
      options: [
        { id: 'final-bonus', title: '领取最后补给', description: '立即获得 2 点，按本局结果结算。', reward: 2 },
        { id: 'final-save', title: '把余额留到最后', description: '赢下本局时至少保留 8 点，即可解锁「有备而来」。', finale: 'balance' }
      ]
    }
  };

  const ENDINGS = [
    { id: 'sprint-win', title: '抢先一步', description: '你在期限内完成了最后的进化目标，也赢下了本局。' },
    { id: 'reserve-win', title: '有备而来', description: '你把储备留到了最后，并赢下了本局。' },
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
    if (day < run.lastChoiceDay + MIN_CHAPTER_GAP) return null;
    if (decisions === 1 && (snapshot.cureOn || day >= SECOND_CHAPTER_DAY)) return DIALOGS[run.route];
    if (decisions !== 2 || run.objective || !(snapshot.cure >= 60 || snapshot.progress >= 65 || day >= THIRD_CHAPTER_DAY)) return null;
    if (run.route === 'sprint') return DIALOGS.finalSprint;
    return run.voucher === 'held' ? DIALOGS.finalVoucher : DIALOGS.finalReserve;
  }

  function trackObjective(day, action) {
    const objective = run.objective;
    if (!objective) return 0;
    if (day > objective.deadline) {
      run.objective = null;
      run.objectiveStatus = 'expired';
      return 0;
    }
    if (action !== 'purchase') return 0;
    objective.count++;
    if (objective.count < objective.target) return 0;
    run.objective = null;
    run.objectiveStatus = 'complete';
    return 2;
  }

  function goalText(snapshot) {
    if (run.ending) return '本轮章节已结算。';
    if (run.dialog) return '请完成本章选择。';
    if (run.objective) {
      const objective = run.objective;
      return '在第 ' + objective.deadline + ' 天结束前完成付费进化（' + objective.count + '/' + objective.target + '）。';
    }
    if (run.history.length === 0) return '收集 3 枚金色气泡（' + run.gold + '/3），或推进到第 18 天。';
    if (run.history.length === 1) return '解药启动或到第 ' + SECOND_CHAPTER_DAY + ' 天时开启第二章。';
    if (run.history.length === 2) {
      const nextChapter = '随局势推进开启第三章，最迟第 ' + THIRD_CHAPTER_DAY + ' 天。';
      if (run.objectiveStatus === 'complete') return '进化目标已完成，获得 2 点。' + nextChapter;
      if (run.objectiveStatus === 'expired') return '进化目标已到期。' + nextChapter;
      if (run.voucher === 'held') return '储备券已保留。' + nextChapter;
      return nextChapter;
    }
    if (run.finale === 'balance') {
      const points = Math.min(RESERVE_GOAL, Math.max(0, Math.floor(snapshot.points)));
      return '赢下本局时保留至少 ' + RESERVE_GOAL + ' 点（' + points + '/' + RESERVE_GOAL + '）。';
    }
    if (run.finale === 'voucher') return '带着储备券赢下本局。';
    if (run.finale === 'upgrade' && run.objectiveStatus === 'complete') return '最后的进化目标已完成，获得 2 点。继续争取胜利。';
    if (run.finale === 'upgrade' && run.objectiveStatus === 'expired') return '最后的进化目标已到期。继续完成本局。';
    return '本章选择已完成。继续完成本局。';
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
      chapter: 1, lastChoiceDay: 0, gold: 0, history: [], route: null, voucher: null,
      objective: null, objectiveStatus: null, finale: null, dialog: null, ending: null
    };
    view = null;
    publish(snapshot);
  }

  function update(snapshot, action) {
    if (!run || run.ending || run.dialog) return 0;
    const day = Math.floor(snapshot.day);
    if (run.history.length === 0 && action === 'bubble') run.gold++;
    const reward = trackObjective(day, action);
    const dialog = nextDialog(snapshot, day);
    if (dialog) {
      run.chapter = run.history.length + 1;
      run.dialog = dialog;
    }
    publish(snapshot);
    return reward;
  }

  function choose(optionId, snapshot) {
    if (!run || !run.dialog) return 0;
    const option = run.dialog.options.find(function (candidate) { return candidate.id === optionId; });
    if (!option) return 0;
    run.lastChoiceDay = Math.floor(snapshot.day);
    run.history.push({ title: run.dialog.title, choice: option.title });
    run.dialog = null;
    if (option.route) run.route = option.route;
    if (option.voucher) run.voucher = option.voucher;
    if (option.finale) run.finale = option.finale;
    if (option.upgrades) {
      run.objective = { target: option.upgrades, count: 0, deadline: run.lastChoiceDay + option.days };
      run.objectiveStatus = null;
    }
    publish(snapshot);
    return option.reward || 0;
  }

  function end(won, snapshot) {
    if (!run || run.ending) return;
    let ending = won ? regularWin : loss;
    if (won && run.finale === 'upgrade' && run.objectiveStatus === 'complete') ending = sprintWin;
    if (won && (run.finale === 'voucher' || (run.finale === 'balance' && snapshot.points >= RESERVE_GOAL))) ending = reserveWin;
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
    isChoosing: function () { return Boolean(run && run.dialog); }
  };
})();
