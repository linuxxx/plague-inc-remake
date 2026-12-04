/* 人类应对、原树进化选择与因果记录。 */
(function () {
  'use strict';

  function create(options) {
    var onChoose = options && options.onChoose;
    var dialog = document.getElementById('strategyDialog');
    var title = document.getElementById('strategyTitle');
    var description = document.getElementById('strategyDescription');
    var choices = document.getElementById('strategyOptions');
    var continueOptions = document.getElementById('strategyContinueOptions');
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
    var currentDecision = null;
    var decisionKey = '';
    var worldKey = '';
    var endingKey = '';
    var previousFocus = null;
    var choiceButtons = [];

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
          actor.textContent = entry.actor === 'human' ? '人类应对' : '玩家进化';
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
    }

    function restoreFocus() {
      var target = previousFocus;
      previousFocus = null;
      if (!target || !target.isConnected || target.disabled || !target.getClientRects().length
          || target.closest('[inert]')) {
        target = brief.hidden ? document.getElementById('sp0') : brief;
      }
      if (target) target.focus({preventScroll:true});
    }

    function renderDecision(pending) {
      currentDecision = pending;
      if (!pending) {
        decisionKey = '';
        if (dialog.open) {
          dialog.close();
          restoreFocus();
        }
        return;
      }
      setText(title, pending.title);
      setText(description, pending.description);
      var key = pending.id + '|' + pending.options.map(function (option) { return option.id; }).join('|');
      if (key !== decisionKey) {
        decisionKey = key;
        choiceButtons = pending.options.map(function (option) {
          var button = document.createElement('button');
          button.type = 'button';
          button.className = 'strategy-option';
          button.dataset.choiceId = option.id;
          var heading = document.createElement('span');
          heading.className = 'strategy-option-heading';
          var label = document.createElement('strong');
          label.className = 'strategy-option-label';
          var cost = document.createElement('span');
          cost.className = 'strategy-option-cost';
          heading.append(label, cost);
          var detail = document.createElement('span');
          detail.className = 'strategy-option-detail';
          var reason = document.createElement('span');
          reason.className = 'strategy-option-reason';
          button.append(heading, detail, reason);
          button.addEventListener('click', function () {
            if (button.disabled || !currentDecision) return;
            if (typeof onChoose === 'function') onChoose(button.dataset.choiceId);
          });
          return button;
        });
        choices.replaceChildren.apply(choices, choiceButtons.filter(function (button) { return button.dataset.choiceId !== 'continue'; }));
        continueOptions.replaceChildren.apply(continueOptions, choiceButtons.filter(function (button) { return button.dataset.choiceId === 'continue'; }));
        choices.scrollTop = 0;
      }
      pending.options.forEach(function (option, index) {
        var button = choiceButtons[index];
        button.disabled = !!option.disabled;
        button.dataset.cat = option.cat || '';
        setText(button.querySelector('.strategy-option-label'), option.label);
        var cost = button.querySelector('.strategy-option-cost');
        cost.hidden = !option.nodeId || !Number.isFinite(option.cost);
        setText(cost, option.cost + ' DNA');
        setText(button.querySelector('.strategy-option-detail'), option.description);
        var reason = button.querySelector('.strategy-option-reason');
        setText(reason, option.disabledReason);
        reason.hidden = !option.disabledReason;
      });
      if (!dialog.open) {
        previousFocus = document.activeElement;
        dialog.showModal();
        var first = dialog.querySelector('button:enabled');
        if (first) first.focus({preventScroll:true});
      }
    }

    function render(view) {
      brief.hidden = !view;
      data.hidden = !view;
      if (!view) {
        worldKey = '';
        renderDecision(null);
        return;
      }
      var lines = view.statusLines || [];
      var entries = view.history || [];
      var objective = view.objective || null;
      var nextText = view.pending ? '进化选择：购买项目或继续自行进化'
        : Number.isFinite(view.nextDay) ? '下次人类复评：第 ' + Math.ceil(view.nextDay) + ' 天'
        : '继续进化，争取在解药完成前达成全球目标';
      var key = JSON.stringify([lines, entries, nextText, objective]);
      if (key !== worldKey) {
        worldKey = key;
        var compactNext = view.pending ? '选择下一项进化'
          : Number.isFinite(view.nextDay) ? '第 ' + Math.ceil(view.nextDay) + ' 天人类复评' : '查看进化与人类应对';
        var deadlineText = objective && Number.isFinite(objective.deadline)
          ? '下次人类复评：第 ' + Math.ceil(objective.deadline) + ' 天' : objective && objective.deadline || '';
        var progressText = objective && objective.progress != null ? objective.progress : '';
        brief.dataset.kind = objective && objective.kind || 'pending';
        setText(briefText, objective ? objective.title : compactNext);
        setText(briefProgress, progressText);
        setText(briefDeadline, deadlineText);
        brief.title = [objective && objective.description, progressText, deadlineText, nextText].filter(Boolean).concat(lines).join('；')
          + '。点击查看进化记录、人类措施与实际后果。';
        objectiveBox.hidden = !objective;
        setText(document.getElementById('strategyObjectiveTitle'), objective && objective.title);
        setText(document.getElementById('strategyObjectiveDescription'), objective && objective.description);
        setText(document.getElementById('strategyObjectiveProgress'), progressText);
        setText(document.getElementById('strategyObjectiveDeadline'), deadlineText);
        setText(next, nextText);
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
      renderDecision(view.pending);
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

    dialog.addEventListener('cancel', function (event) { event.preventDefault(); });
    dialog.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
      }
    });
    brief.addEventListener('click', function () {
      var help = document.getElementById('guideHelp');
      if (help && !help.hidden) document.getElementById('guideClose').click();
      var dataTab = document.querySelector('.tabs button[data-cat="data"]');
      if (dataTab) dataTab.click();
      data.scrollIntoView({block:'start'});
      data.focus({preventScroll:true});
    });

    return {render:render, showEnding:showEnding, isOpen:function () { return dialog.open; }};
  }

  window.GameStrategyUI = {create:create};
})();
