/* 独立开局界面：不依赖地图或模拟内核。 */
(function(){
  const options=window.GameSetupOptions, progress=window.GamePathogenProgress;
  const cards=document.getElementById('pathoCards'), difficulties=document.getElementById('diffRow');
  const pick=document.getElementById('btnPick');
  const state={chosen:null,difficulty:'normal'};
  const order=['demon','covid','bacteria','virus','fungus','parasite'];
  cards.innerHTML=order.map(function(id,index){
    const p=options.pathogens[id], unlocked=id==='demon'||id==='covid'||(progress?progress.isUnlocked(id):id==='bacteria');
    const cleared=progress&&progress.isCleared(id);
    return '<button type="button" class="card'+(unlocked?'':' pathogen-locked')+'" data-k="'+id+'" aria-pressed="false" aria-disabled="'+!unlocked+'"'+(unlocked?'':' disabled')+'><span class="ci" aria-hidden="true">'+p.ic+'</span><span class="cm"><b>'+p.name+(cleared?' 🏆':'')+'</b><span>'+p.desc+'</span>'+(unlocked?'':'<span class="pathogen-requirement">先通关'+options.pathogens[order[index-1]].name+'</span>')+'</span></button>';
  }).join('');
  function select(event){
    const button=event.target.closest('button[data-k]');
    if(!button||button.disabled)return;
    state.chosen=button.dataset.k;
    cards.querySelectorAll('button').forEach(function(card){const on=card===button;card.classList.toggle('on',on);card.setAttribute('aria-pressed',String(on));});
  }
  function difficulty(event){
    const button=event.target.closest('button[data-d]');
    if(!button)return;
    state.difficulty=button.dataset.d;
    difficulties.querySelectorAll('button').forEach(function(card){const on=card===button;card.classList.toggle('on',on);card.setAttribute('aria-pressed',String(on));});
    document.getElementById('diffNote').textContent=options.difficulties[state.difficulty].note;
  }
  cards.addEventListener('click',select);difficulties.addEventListener('click',difficulty);
  difficulty({target:difficulties.querySelector('[data-d="normal"]')});
  pick.textContent='地图准备中…';pick.disabled=true;
  window.GameSetup={release:function(){
    cards.removeEventListener('click',select);difficulties.removeEventListener('click',difficulty);
    pick.textContent='选择起始国家';
    return state;
  }};
})();
