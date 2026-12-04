/* 首次游玩提示和随时可查的玩法说明。 */
(function () {
  'use strict';

  const storageKey = 'plague-inc-guide-seen';
  const step = document.getElementById('guideStep');
  const stepTitle = document.getElementById('guideStepTitle');
  const stepText = document.getElementById('guideStepText');
  const skip = document.getElementById('guideSkip');
  const toggle = document.getElementById('guideToggle');
  const help = document.getElementById('guideHelp');
  const close = document.getElementById('guideClose');
  const helpSiblings = Array.from(help.parentElement.children).filter(element => element !== help);
  const prompts = {
    pick: ['先在地图上选个起点', '点选起始国家，再确认开局。'],
    collect: ['收集基因点数', '点金色气泡，数字就是点数。'],
    upgrade: ['试一次进化', '在「传播」「症状」或「能力」页点一个亮起的项目。']
  };
  const encountered = new Set();
  let activePrompt;
  let dismissed = false;

  try { dismissed = localStorage.getItem(storageKey) === '1'; } catch (err) {}

  function dismissGuide() {
    dismissed = true;
    step.hidden = true;
    try { localStorage.setItem(storageKey, '1'); } catch (err) {}
  }

  function setStage(stage) {
    if (dismissed) return;
    encountered.add(stage);

    if (encountered.has('upgrade') && encountered.has('done')) {
      dismissGuide();
      return;
    }

    const next = encountered.has('upgrade') ? 'upgrade'
      : encountered.has('collect') ? 'collect'
      : encountered.has('pick') ? 'pick' : undefined;
    if (next === activePrompt) return;
    activePrompt = next;

    step.hidden = false;
    stepTitle.textContent = prompts[next][0];
    stepText.textContent = prompts[next][1];
  }

  function setHelpOpen(open) {
    help.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    helpSiblings.forEach(element => { element.inert = open; });
    document.dispatchEvent(new CustomEvent('game-help-toggle',{detail:{open:open}}));
    if (open) {
      help.scrollTop = 0;
      close.focus();
    } else {
      toggle.focus();
    }
  }

  skip.addEventListener('click', function () {
    dismissGuide();
    toggle.focus();
  });
  toggle.addEventListener('click', function () { setHelpOpen(help.hidden); });
  close.addEventListener('click', function () { setHelpOpen(false); });
  help.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setHelpOpen(false);
    }
  });
  toggle.hidden = false;

  window.GameGuide = { setStage: setStage, isHelpOpen: () => !help.hidden };
})();
