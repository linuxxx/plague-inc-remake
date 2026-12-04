/* 人类通报、自由进化与因果记录。 */
(function () {
  'use strict';

  function create() {
    var brief = document.getElementById('strategyBrief');
    var briefText = document.getElementById('strategyBriefText');
    var briefProgress = document.getElementById('strategyBriefProgress');
    var briefDeadline = document.getElementById('strategyBriefDeadline');
    var data = document.getElementById('strategyData');
    var objectiveBox = document.getElementById('strategyObjective');
    var next = document.getElementById('strategyNext');
    var status = document.getElementById('strategyStatus');
    var history = document.getElementById('strategyHistory');
    var ending = document.getElementById('strategyEnding');
    var worldKey = '';
    var endingKey = '';

    function setText(element, value) {
      value = value == null ? '' : String(value);
      if (element.textContent !== value) element.textContent = value;
    }

    function renderHistory(list, entries) {
      list.replaceChildren.apply(list, entries.map(function (entry) {
        var item = document.createElement('li');
        if (entry.actor === 'human' || entry.actor === 'player' || entry.actor === 'mother') {
          item.dataset.actor = entry.actor === 'human' ? 'human' : 'player';
          var actor = document.createElement('span');
          actor.className = 'strategy-history-actor';
          actor.textContent = entry.actor === 'human' ? '防控' : '进化';
          item.append(actor);
        }
        var when = document.createElement('small');
        when.textContent = '第 ' + Math.floor(entry.day || 0) + ' 天 · ' + entry.title;
        var choice = document.createElement('strong');
        choice.textContent = entry.choice;
        var effect = document.createElement('p');
        effect.textContent = entry.effect;
        item.append(when, choice, effect);
        return item;
      }));
      list.hidden = entries.length === 0;
      var disclosure = list.closest('details');
      if (disclosure) disclosure.hidden = entries.length === 0;
    }

    function render(view) {
      brief.hidden = !view;
      data.hidden = !view || (!(view.statusLines || []).length && !(view.history || []).length);
      if (!view) {
        worldKey = '';
        return;
      }
      var lines = view.statusLines || [];
      var entries = view.history || [];
      var objective = view.objective || null;
      var headline = view.headline || '防控动态';
      var compactStatus = view.compactStatus || '';
      var key = JSON.stringify([lines, entries, headline, compactStatus, objective]);
      if (key !== worldKey) {
        worldKey = key;
        brief.dataset.kind = objective && objective.kind || 'bulletin';
        setText(briefText, headline);
        setText(briefProgress, compactStatus);
        briefProgress.hidden = !compactStatus;
        setText(briefDeadline, '');
        briefDeadline.hidden = true;
        brief.title = '查看防控记录';
        brief.setAttribute('aria-label', headline + '，查看防控记录');
        objectiveBox.hidden = true;
        next.hidden = true;
        setText(next, '');
        status.replaceChildren.apply(status, lines.map(function (line) {
          var item = document.createElement('li');
          item.textContent = line;
          return item;
        }));
        status.hidden = lines.length === 0;
        document.getElementById('strategyStatusTitle').hidden = lines.length === 0;
        document.getElementById('strategyHistoryTitle').hidden = entries.length === 0;
        renderHistory(history, entries);
      }
    }

    function showEnding(result) {
      ending.hidden = !result;
      if (!result) { endingKey = ''; return; }
      var key = JSON.stringify(result);
      if (key === endingKey) return;
      endingKey = key;
      setText(document.getElementById('strategyEndingTitle'), '因果回顾');
      setText(document.getElementById('strategyEndingSummary'), result.summary);
      var evidence = result.evidence || [];
      var evidenceList = document.getElementById('strategyEndingEvidence');
      evidenceList.replaceChildren.apply(evidenceList, evidence.map(function (record) {
        var item = document.createElement('li');
        item.textContent = typeof record === 'string' ? record : [record.label, record.value].filter(function (value) { return value != null; }).join('：');
        return item;
      }));
      evidenceList.hidden = evidence.length === 0;
      renderHistory(document.getElementById('strategyEndingHistory'), result.history || []);
    }

    brief.addEventListener('click', function () {
      var help = document.getElementById('guideHelp');
      if (help && !help.hidden) document.getElementById('guideClose').click();
      var dataTab = document.querySelector('.tabs button[data-cat="data"]');
      if (dataTab) dataTab.click();
      if (!data.hidden) {
        data.scrollIntoView({block:'start'});
        data.focus({preventScroll:true});
      }
    });

    return {render:render, showEnding:showEnding};
  }

  window.GameStrategyUI = {create:create};
})();
