/* 每局挑战与本地徽章。 */
(function () {
  'use strict';

  const STORAGE_KEY = 'plague-inc-challenge-v1';
  const CATEGORIES = { tra: '传播', sym: '症状', abi: '能力' };
  const GOALS = [
    { id: 'quick', title: '快手', deadline: 40, target: 6, description: '收集 6 个金色气泡。' },
    { id: 'reserve', title: '点数储备', deadline: 55, target: 14, description: '把当前基因点数攒到 14 点。' },
    { id: 'versatile', title: '多面手', deadline: 85, target: 3, description: '在「传播」「症状」「能力」各购买一次。' }
  ];
  const STATUS = { active: '进行中', earned: '已完成', expired: '已到期', unfinished: '本局未完成' };
  let record = { tried: [], last: null, badges: [] };
  let round = null;

  function knownId(id) {
    return GOALS.some(goal => goal.id === id);
  }

  function validIds(value) {
    return Array.isArray(value) ? Array.from(new Set(value.filter(knownId))) : [];
  }

  function readRecord() {
    try {
      const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY));
      if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return record;
      return {
        tried: validIds(saved.tried),
        last: knownId(saved.last) ? saved.last : null,
        badges: Array.from(new Set(record.badges.concat(validIds(saved.badges))))
      };
    } catch (error) {
      return record;
    }
  }

  function saveRecord() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
    } catch (error) {
      // 存储不可用时也保留当前页面中的徽章与抽取进度。
    }
  }

  function randomIndex(length) {
    if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
      const random = window.crypto.getRandomValues(new Uint32Array(1));
      return Math.floor(random[0] / 0x100000000 * length);
    }
    return Date.now() % length;
  }

  function writeText(id, value) {
    const node = document.getElementById(id);
    if (node && node.textContent !== value) node.textContent = value;
    return node;
  }

  function render() {
    const medals = GOALS.filter(goal => record.badges.includes(goal.id)).map(goal => goal.title);
    writeText('challengeMedals', '徽章 ' + medals.length + ' / ' + GOALS.length
      + (medals.length ? ' · ' + medals.join('、') : ''));
    if (!round) return;
    const goal = round.goal;
    const unit = goal.id === 'quick' ? ' 个' : goal.id === 'reserve' ? ' 点' : ' 项';
    let progress = round.amount + ' / ' + goal.target + unit + ' · ' + STATUS[round.status];
    if (goal.id === 'versatile' && round.status === 'active' && round.amount > 0) {
      const remaining = Object.keys(CATEGORIES).filter(key => !round.categories.has(key)).map(key => CATEGORIES[key]);
      progress += ' · 待购 ' + remaining.join('、');
    }
    writeText('challengeTitle', goal.title);
    writeText('challengeDetail', '第 ' + goal.deadline + ' 天前，' + goal.description);
    writeText('challengeProgress', progress);
    const result = writeText('challengeResult', round.ended ? goal.title + ' · ' + STATUS[round.status] : '');
    const hideResult = !round.ended;
    if (result && result.hidden !== hideResult) result.hidden = hideResult;
  }

  function start() {
    if (round && !round.ended) return;
    record = readRecord();
    let available = GOALS.filter(goal => !record.tried.includes(goal.id));
    if (!available.length) {
      record.tried = [];
      available = GOALS.filter(goal => goal.id !== record.last);
    }
    const goal = available[randomIndex(available.length)];
    record.tried.push(goal.id);
    record.last = goal.id;
    saveRecord();
    round = { goal, amount: 0, categories: new Set(), status: 'active', ended: false };
    render();
  }

  function assess(day, points, event, category) {
    if (!round || round.ended || round.status !== 'active' || !Number.isFinite(day)) return;
    const goal = round.goal;
    if (day >= goal.deadline) {
      round.status = 'expired';
    } else {
      if (goal.id === 'quick' && event === 'bubble') round.amount++;
      if (goal.id === 'reserve' && Number.isFinite(points)) {
        round.amount = Math.min(goal.target, Math.max(0, Math.floor(points)));
      }
      if (goal.id === 'versatile' && event === 'purchase' && Object.prototype.hasOwnProperty.call(CATEGORIES, category)) {
        round.categories.add(category);
        round.amount = round.categories.size;
      }
      if (round.amount >= goal.target) {
        record = readRecord();
        if (!record.badges.includes(goal.id)) {
          record.badges.push(goal.id);
          saveRecord();
        }
        round.status = 'earned';
      }
    }
    render();
  }

  function end(day, points) {
    if (!round || round.ended) return;
    assess(day, points);
    if (round.status === 'active') round.status = 'unfinished';
    round.ended = true;
    render();
  }

  record = readRecord();
  render();
  window.GameChallenge = {
    start,
    update(day, points) { assess(day, points); },
    bubble(day, points) { assess(day, points, 'bubble'); },
    purchase(category, day, points) { assess(day, points, 'purchase', category); },
    end
  };
})();
