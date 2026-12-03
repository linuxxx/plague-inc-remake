/* 关卡模式的选择、侧栏和结算视图。 */
(function () {
  'use strict';

  const app = document.getElementById('app');
  const mode = document.getElementById('modePicker');
  const panel = document.getElementById('campaignPanel');
  const chapter = document.getElementById('campaignChapter');
  const title = document.getElementById('campaignTitle');
  const goal = document.getElementById('campaignGoal');
  const choice = document.getElementById('campaignChoice');
  const choiceTitle = document.getElementById('campaignChoiceTitle');
  const choiceText = document.getElementById('campaignChoiceText');
  const pauseChapter = document.getElementById('campaignPauseChapter');
  const options = document.getElementById('campaignOptions');
  const helpToggle = document.getElementById('guideToggle');
  const speeds = app.querySelectorAll('.spd button');
  const result = document.getElementById('campaignResult');
  const endingTitle = document.getElementById('campaignEndingTitle');
  const endingDescription = document.getElementById('campaignEndingDescription');
  const path = document.getElementById('campaignPath');
  const history = document.getElementById('campaignHistory');
  const endingCount = document.getElementById('campaignEndingCount');

  let choose;
  let revision;
  let dialogId = null;
  let previousFocus;

  function getMode() {
    return mode.querySelector('input:checked').value;
  }

  function onChoice(handler) {
    choose = handler;
  }

  options.addEventListener('click', function (event) {
    const button = event.target.closest('button[data-campaign-option]');
    if (button && choose) choose(button.dataset.campaignOption);
  });

  function lockChoiceControls(locked) {
    helpToggle.disabled = locked;
    speeds.forEach(function (button) { button.disabled = locked; });
  }

  function renderChoice(dialog) {
    const nextId = dialog ? dialog.id : null;
    if (nextId === dialogId) return;

    if (dialog) {
      if (dialogId === null) {
        if (helpToggle.getAttribute('aria-expanded') === 'true') helpToggle.click();
        previousFocus = document.activeElement;
      }
      lockChoiceControls(true);
      panel.classList.add('is-choosing');
      choice.dataset.dialogId = nextId;
      choiceTitle.textContent = dialog.title;
      choiceText.textContent = dialog.text;
      options.replaceChildren(...dialog.options.map(function (option) {
        const button = document.createElement('button');
        const label = document.createElement('strong');
        const detail = document.createElement('span');
        button.type = 'button';
        button.dataset.campaignOption = option.id;
        label.textContent = option.title;
        detail.textContent = option.description;
        button.append(label, detail);
        return button;
      }));
      choice.hidden = false;
      choice.scrollTop = 0;
      choiceTitle.focus({ preventScroll: true });
    } else {
      const restoreFocus = choice.contains(document.activeElement);
      choice.hidden = true;
      panel.classList.remove('is-choosing');
      lockChoiceControls(false);
      delete choice.dataset.dialogId;
      options.replaceChildren();
      if (restoreFocus && !panel.hidden) {
        const target = previousFocus && previousFocus !== document.body && previousFocus.getClientRects().length
          ? previousFocus : title;
        target.focus({ preventScroll: true });
      }
      previousFocus = null;
    }
    dialogId = nextId;
  }

  function renderResult(view) {
    const ending = view && view.ending;
    result.hidden = !ending;
    if (!ending) {
      delete result.dataset.endingId;
      return;
    }

    result.dataset.endingId = ending.id;
    endingTitle.textContent = ending.title;
    endingDescription.textContent = ending.description;
    path.hidden = view.history.length === 0;
    history.replaceChildren(...view.history.map(function (entry) {
      const item = document.createElement('li');
      item.textContent = entry.title + ' · ' + entry.choice;
      return item;
    }));
    const unlocked = view.endings.filter(function (item) { return item.unlocked; });
    endingCount.textContent = '已解锁 ' + unlocked.length + ' / ' + view.endings.length + ' 个结局'
      + (unlocked.length ? ' · ' + unlocked.map(function (item) { return item.title; }).join('、') : '');
  }

  function render(view) {
    if (!view) {
      if (panel.hidden) return;
      revision = undefined;
      panel.hidden = true;
      delete panel.dataset.chapter;
      delete app.dataset.campaignChapter;
      renderChoice(null);
      renderResult(null);
      return;
    }
    if (view.revision === revision) return;
    revision = view.revision;

    panel.hidden = false;
    panel.dataset.chapter = view.chapter;
    app.dataset.campaignChapter = view.chapter;
    chapter.textContent = '第 ' + view.chapter + ' 章';
    pauseChapter.textContent = chapter.textContent + ' · ';
    title.textContent = view.title;
    goal.textContent = view.goal;
    renderChoice(view.dialog);
    renderResult(view);
  }

  window.GameCampaignUI = { getMode: getMode, onChoice: onChoice, render: render };
})();
