(function(root){
'use strict';
const $=id=>document.getElementById(id),esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),fmt=n=>n>=1e8?(n/1e8).toFixed(2)+'亿':n>=1e4?(n/1e4).toFixed(2)+'万':Math.round(n).toLocaleString('zh-CN');
function country(s,i){const c=s.cs[i],r=root.DemonGame.snapshot(s,c);return '<h4>'+esc(c.n)+' · 恶魔链接</h4><div class="g"><span>宿主 <b>'+fmt(c.inf)+'</b></span><span>死亡 <b>'+fmt(c.dead)+'</b></span><span>下一天链接 '+fmt(r.dailyNew)+' · 康复 '+fmt(r.dailyRecovered)+' · 死亡 '+fmt(r.dailyDeaths)+'</span><span>空港 '+(c.airC?'关闭':'开放')+' · 海港 '+(c.seaC?'关闭':'开放')+' · 边境 '+(c.landC?'关闭':'开放')+'</span><span>已执行响应 '+c.demonLocal.actions.length+' 项</span></div>';}
function hud(s){$('demonHelp').hidden=false;$('covidHelp').hidden=true;$('classicHelp').hidden=true;$('motherHealth').hidden=true;$('openingPressure').hidden=true;$('cureLabel').textContent='驱魔解药';$('curePct').textContent=s.cure.toFixed(1)+'%';$('cureBar').style.width=s.cure+'%';}
function endStats(s){return '全球死亡 <b>'+fmt(s.dead)+'</b><br>剩余人类 <b>'+fmt(Math.floor(Math.max(0,s.totalPop-s.dead)))+' 人</b><br>已链接地区 '+s.ctryCount+'/'+s.cs.length+' · 已进化 '+Object.keys(s.owned).length+' / 57<br>驱魔解药 '+s.cure.toFixed(1)+'% · 事件 '+s.demon.events.length+' / 23';}
function render(s){const el=$('demonData');Array.from($('dataview').children).forEach(x=>x.hidden=x!==el&&x.id!=='upgradeObservations');el.hidden=false;const signature=s.day+'|'+Object.keys(s.owned).join(',')+'|'+s.demon.events.join(',');if(el.dataset.signature===signature)return;el.dataset.signature=signature;
 el.innerHTML='<h2>A Demon Awakens · 恶魔苏醒</h2><p>第 '+Math.floor(s.day)+' 天 · 14项传播 / 34项症状 / 9项能力。恐惧、痛苦、憎恨三条路线；使人类灭绝才能获胜。</p><section class="cv-card">'+endStats(s)+'<p>研究人力 '+(root.GameResearch.capacity(s)*100).toFixed(2)+'% · 研发速度 '+(s.cureRate||0).toFixed(4)+' 个百分点/天</p></section><section class="cv-card"><h3>已触发事件</h3><ol>'+s.demon.eventLog.map(x=>'<li>第'+x.day+'天 · <b>'+esc(x.title)+'</b>：'+esc(x.text)+'</li>').join('')+'</ol></section><section class="cv-card"><h3>人类响应</h3><ol>'+s.responseReports.slice(-25).reverse().map(x=>'<li>第'+Math.floor(x.day)+'天 · '+esc(x.agency)+'：'+esc(x.title)+'</li>').join('')+'</ol></section><details class="compact-details"><summary>原作数据与兼容说明</summary><p>原作 R34LM / Indiana Scones，v0.5。57项原始进化、显式前置、23个事件、29项响应均已导入。原作基础数值保留；网页每日传播、康复、死亡和研究公式为兼容实现，不宣称与原版引擎逐帧一致。每项症状额外降低康复并增加致死，每项能力额外减慢研究。恐惧结局作为事件保留，本局统一要求人类灭绝。</p><a href="https://steamcommunity.com/sharedfiles/filedetails/?id=317178241" target="_blank" rel="noopener">原作者与工坊说明</a> · <a href="data/demon/README.md" target="_blank" rel="noopener">数据映射与差异清单</a><h3>进化数值</h3>'+root.DemonGame.nodes.map(n=>'<p><b>'+esc(n.n)+' / '+esc(n.originalName)+'</b> · '+n.c+' DNA<br>'+esc(root.DemonGame.effectText(n))+'</p>').join('')+'</details>';
}
// A victory recalls the last route the player actually completed.
const finales = {
 'Mindless Terror':{route:'恐惧',pose:'nightmare',cue:'winFear',caption:'最后一盏灯熄灭了。门外的脚步声终于停了。'},
 'Suicidal':{route:'痛苦',pose:'collapse',cue:'winPain',caption:'最后一声心跳落下。寂静中，再也没有人醒来。'},
 'Explosive Rage':{route:'憎恨',pose:'rupture',cue:'winHatred',caption:'最后一声怒吼散去。空荡的街道上只剩回声。'}
};
function finale(s){
 for(let i=(s.evolutionPurchases||[]).length-1;i>=0;i--){
   const id=s.evolutionPurchases[i].id;
   const node=root.DemonGame.nodes.find(n=>n.id===id);
   if(node && s.owned[id] && finales[node.originalName])return finales[node.originalName];
 }
 const owned=Object.keys(finales).filter(name=>root.DemonGame.has(s,name));
 return owned.length===1 ? finales[owned[0]] : null;
}
const difficulties=['easy','normal','hard'];
const clearKey=(ending,diff)=>'plague-demon-clear-v1.'+ending.cue+'.'+diff;
function recordClear(ending,diff){
 if(!difficulties.includes(diff))return;
 for(const storage of ['localStorage','sessionStorage']){
   try{root[storage].setItem(clearKey(ending,diff),'1');return;}catch(_){}
 }
}
function cleared(ending,diff){
 return ['localStorage','sessionStorage'].some(storage=>{
   try{return root[storage].getItem(clearKey(ending,diff))==='1';}catch(_){return false;}
 });
}
function renderHonors(selected){
 const row=$('demonHonors');row.hidden=!selected;
 if(!selected)return;
 row.replaceChildren(...Object.values(finales).map(ending=>{
   const best=difficulties.slice().reverse().find(diff=>cleared(ending,diff));
   const badge=document.createElement('span');
   const name=document.createElement('b');
   name.textContent=ending.route;
   badge.append(name,best ? root.DIFFICULTIES[best].name+'已通关' : '未通关');
   if(best)badge.className='cleared';
   return badge;
 }));
}
root.DemonUI={hud,country,render,endStats,finale,recordClear,renderHonors};
})(window);
