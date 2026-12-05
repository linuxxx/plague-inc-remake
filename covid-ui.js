(function(){
  'use strict';
  const evidence=window.CovidEvidence,calibration=window.CovidCalibration,report=window.CovidCalibrationReport;
  const sim=window.CovidSim,root=document.getElementById('covidRoot'),KEY='plague-covid-run-v5';
  const launch=document.getElementById('covidStart'),resume=document.getElementById('covidResume'),boot=document.getElementById('covidBoot');
  let state=null,tab='map',paths=[],last=0,accumulator=0,lastSave=0,saveWarning=false,toastTimer=0,suspendedSpeed=0;
  const e=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const num=n=>n>=1e8?(n/1e8).toFixed(2)+'亿':n>=1e4?(n/1e4).toFixed(1)+'万':Math.round(n).toLocaleString('zh-CN');
  const pct=n=>(Math.max(0,n)*100).toFixed(1)+'%';
  const $=id=>document.getElementById(id);
  function hasSave(){try{resume.hidden=!localStorage.getItem(KEY);boot.textContent='';if(resume.hidden&&(localStorage.getItem('plague-covid-run-v1')||localStorage.getItem('plague-covid-run-v2')||localStorage.getItem('plague-covid-run-v3')||localStorage.getItem('plague-covid-run-v4')))boot.textContent='旧版新冠存档已保留；数值模型已升级，请开始校准版新局。';}catch(_){resume.hidden=true;}}
  function save(){if(!state)return;try{localStorage.setItem(KEY,JSON.stringify(state));lastSave=performance.now();saveWarning=false;}catch(_){if(!saveWarning)toast('浏览器未能保存。当前仍可游玩，但关闭页面可能丢失进度。');saveWarning=true;}}
  function toast(text){const t=$('cvToast');if(!t)return;t.textContent=text;t.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.hidden=true,4200);}
  const sources=[
    ['WHO：传播途径','https://www.who.int/news-room/questions-and-answers/item/coronavirus-disease-COVID-19-how-is-it-transmitted','呼吸颗粒、室内通风、症状前与无症状传播。模型把空气、近距离接触和表面传播拆分，权重为游戏假设。'],
    ['WHO：疾病概况','https://www.who.int/news-room/fact-sheets/detail/coronavirus-disease-(covid-19)','症状与高风险人群。发热、咳嗽、疲乏、嗅味觉改变等不会人人同时发生；不是所有感染都会发展成肺炎。'],
    ['WHO：防护用品短缺，2020-03-03','https://www.who.int/news-room/detail/03-03-2020-shortage-of-personal-protective-equipment-endangering-health-workers-worldwide','需求上升、抢购和囤积扰乱供应；游戏将库存、医护优先、限购与扩产分开。'],
    ['教育部：停课不停学，2020-02-12','https://www.moe.gov.cn/srcsite/A06/s3321/202002/t20200212_420435.html','延期开学期间的线上学习安排；游戏计入教育负担与网课支持。'],
    ['北京市：居家工作与视频会议，2020-01-27','https://www.beijing.gov.cn/zhengce/gfxwj/sj/202001/t20200128_1621466.html','弹性工作、减少接触和会议。此为地方政策史料，不代表各国同步执行。'],
    ['中国首款新冠疫苗附条件上市，2020-12-31','https://www.samr.gov.cn/xw/mtjj/art/2023/art_1caa3fc43ca64499ad0727db24906856.html','附条件上市的历史节点；本模型从 2020-12-15 起已有接种记录，不能把上市日期当作应急接种起点。'],
    ['WHO：疫苗保护与有效性','https://www.who.int/news-room/feature-stories/detail/vaccine-efficacy-effectiveness-and-protection','疫苗保护不是 100%；感染保护与防重症保护分开模拟。'],
    ['国家卫健委：防控方案第九版，2022-06-28','https://www.nhc.gov.cn/jkj/c100063/202206/43d498a7de214a5fac8c24b58cf44902.shtml','Omicron 潜伏期多为 2—4 天、症状前传播、重症保护与各项防控措施。'],
    ['新十条落实说明，2022-12-09','https://jx.mof.gov.cn/zt/jgdj/xxjl/202212/t20221209_3856870.htm','一般场所查验调整、居家照护与保障医疗；特殊场所仍有要求。'],
    ['乙类乙管方案，2022-12-26','https://www.beijing.gov.cn/zhengce/zhengcefagui/202212/t20221227_2884853.html','2023-01-08 起管理方式调整；不是病毒消失或所有地区风险归零。']
  ];
  function references(){
    const rate=n=>Number((n*100).toFixed(4))+'%';
    const fmt=p=>p.unit.startsWith('比例')?rate(p.value):Number(p.value.toFixed(3));
    const interval=p=>p.interval?p.interval.map(n=>p.unit.startsWith('比例')?rate(n):n).join('—'):'未列 / 未识别';
    const link=id=>`<a href="${e(evidence.sources[id].url)}" target="_blank" rel="noopener noreferrer">${e(evidence.sources[id].title)} ↗</a>`;
    const vaccineRows=Object.entries(evidence.vaccines).flatMap(([id,v])=>[2,3].map(d=>`<tr><td>${e(v.name)} · ${d} 剂</td><td>${pct(v.omicron.infection[d][0])} → ${pct(v.omicron.infection[d][1])}<br>接种后第 7 → 100 天</td><td>${pct(v.omicron.severe[d][0])} / ${pct(v.omicron.severe[d][1])}<br>＜60 / ≥60 岁</td></tr>`)).join('');
    return window.CovidChinaView.references()+`<section class="cv-card"><div class="cv-eyebrow">通用文献约束 · 版本 5 · ${evidence.reviewed}</div><h2>校准与历史数据</h2><p>传播速度、潜伏期、部分病程结局、疫苗端点及防控参考效果已进入每日模拟。每个研究有自己的地区、时期与结局；跨研究组合仍需验证。策略购买和手动政策会让本局偏离参考情景。</p><div id="cvCalibrationLive"></div><p class="cv-muted">中国接种供给来自 ${window.CovidVaccinationData.records.length} 条历史通报记录。缺失日期使用线性插值，首条前标为无数据，末条后沿用末值；不会把累计剂次当作完成接种人数。</p><p><a href="data/covid/china-vaccination.csv" download>下载接种数据 CSV（含逐条来源）</a> · <a href="data/covid/calibration-report.json" target="_blank" rel="noopener">查看内核校准报告</a></p></section>
    <section class="cv-card"><h2>传播、病程与措施参数</h2><div class="cv-table-wrap"><table class="cv-table"><thead><tr><th>参数 / 单位</th><th>研究点估计</th><th>区间</th><th>来源与接入方式</th></tr></thead><tbody>${evidence.parameters.map(p=>`<tr><td>${e(p.name)}<br><small>${e(p.unit)}</small></td><td>${fmt(p)}</td><td>${interval(p)}</td><td>${link(p.source)}<p>${e(p.mapping)}</p></td></tr>`).join('')}</tbody></table></div><p class="cv-muted">区间为研究报告的 95% 置信 / 可信区间，住院时间一项为四分位距。游戏默认运行点估计，尚未传播全部参数不确定性。</p></section>
    <section class="cv-card"><h2>疫苗：防感染与防重症分开</h2><p>香港 BA.2 研究参考。防感染随接种时间变化；重症或死亡采用对应年龄组端点。第二剂、加强剂不能简单叠加，已感染者的转归风险在感染时锁定。</p><div class="cv-table-wrap"><table class="cv-table"><thead><tr><th>产品与剂次</th><th>防所有感染</th><th>防重症或死亡</th></tr></thead><tbody>${vaccineRows}</tbody></table></div><p>${link('lau')} · ${link('mcmenamin')}</p><p class="cv-muted">三剂重症端点 97.9% 为两款疫苗、各年龄的合并估计，并非每个子组各自的精确值。感染端点第 7 天、重症第 14 天开始计入；超出感染研究的 100 天窗口后保留末端点，不宣称长期保护已知。两剂不足时未单独拟合第一剂效果。</p>${Object.values(evidence.vaccines).map(v=>`<p><strong>${e(v.name)} · Omicron 前：</strong>${e(v.preOmicron.note)} 防感染参考 ${pct(v.preOmicron.infection[0])} → ${pct(v.preOmicron.infection[1])}；临床代理端点 ${pct(v.preOmicron.severe)}。</p>`).join('')}</section>
    <section class="cv-card"><h2>数值验证与尚未拟合的部分</h2><p>${report.checks.filter(c=>c.pass).length} / ${report.checks.length} 项内核核对通过：单个感染者的二代感染数、平均潜伏期、早期年龄组 IFR、死亡与出院时长、接种端点、报告延迟及历史剂次输入。</p><div class="cv-table-wrap"><table class="cv-table"><thead><tr><th>参考阶段</th><th>无干预模型倍增时间</th></tr></thead><tbody>${report.growth.map(x=>`<tr><td>${e(evidence.variants[x.variant].name)}</td><td>${x.doublingDays.toFixed(2)} 天</td></tr>`).join('')}</tbody></table></div><p>早期武汉研究的倍增时间为 7.4 天，本模型为 ${report.growth[0].doublingDays.toFixed(2)} 天；这是仍存在的外部差异。校准核对通过不等于病例曲线、峰值和死亡总量已经通过历史验证。</p><ul>${evidence.residual.map(x=>`<li>${e(x)}</li>`).join('')}</ul></section>
    <section class="cv-card"><h2>研究与更正记录</h2><ol class="cv-source-list">${Object.values(evidence.sources).map(x=>`<li><a href="${e(x.url)}" target="_blank" rel="noopener noreferrer">${e(x.title)} ↗</a><p>${e(x.design)}；${e(x.population)}</p></li>`).join('')}</ol></section><section class="cv-card"><h2>政策与机制史料</h2><ol class="cv-source-list">${sources.map(([title,url,desc])=>`<li><a href="${url}" target="_blank" rel="noopener noreferrer">${title} ↗</a><p>${desc}</p></li>`).join('')}</ol></section>`;
  }
  function renderCalibration(){
    const c=state.cs[state.selected],china=state.cs.find(x=>x.china),observed=calibration.observation(state.day,2),dose=calibration.observation(state.day,0),v=state.chapter==='winter'&&!c.china?calibration.phenotype('omicron'):sim.stage(state);
    const quality={observed:'当日记录',interpolated:'记录间插值',last:'最近记录沿用',unavailable:'此日尚无记录'};
    $('cvCalibrationLive').innerHTML=`<h3>当前地区：${e(c.name)} · ${sim.dateOf(state.day)}</h3><div class="cv-metrics">${metric(state.chapter==='winter'&&c.china?'阶段参考再生数（含历史响应）':'阶段参考 R₀',v.r0.toFixed(2))}${metric('本局有效 R 近似',c.rEffective.toFixed(2),'包含易感与防控；非通报反演')}${metric('疫苗参考',e(evidence.vaccines[c.vaccineProduct].name))}${metric('今日接种 / 剂次供给',num(c.dosesToday)+' / '+num(c.vaccineSupply))}${metric('中国历史完成基础接种',observed.value===null?'暂无记录':pct(observed.value/evidence.china.population),quality[observed.kind])}${metric('本局中国完成基础接种',china?pct(china.coverage):'无中国地区')}${metric('中国历史累计剂次',dose.value===null?'暂无记录':num(dose.value),quality[dose.kind])}${metric('本局中国累计使用',china?num(china.dosesGiven):'无中国地区')}</div><p class="cv-muted">历史供给约束接种上限，实际使用还取决于本局政策和剂次资格；完成接种率不会强行贴合历史。中国切换为 BNT162b2 属于对照假设，并非大陆历史接种产品；其他地区品种与供应为代理。</p><p class="cv-hint">${state.owned.length?'已启用 '+state.owned.length+' 个游戏策略修正，本局已偏离未经策略修改的校准基线。':(state.chapter==='winter'?'中国年末篇章使用拟合传播阶段，自动切换历史响应；其他地区仍为背景模拟。':'尚未购买游戏策略；社会自动响应阈值仍属于情景假设。')}</p>`;
  }
  function enter(saved){
    if(!window.MAPDATA?.countries?.length){boot.textContent='地图仍在加载，请稍后再试。';return;}
    if(saved){
      try{const parsed=JSON.parse(localStorage.getItem(KEY));if(!sim.valid(parsed)||parsed.cs.length!==window.MAPDATA.countries.length)throw Error('存档数据校验未通过');state=parsed;}catch(error){console.warn('新冠场景续玩失败：',error);boot.textContent='存档不完整或版本不兼容。可直接开始新场景。';return;}
    }else state=sim.create(window.MAPDATA.countries,$('covidRole').value,undefined,{vaccineProduct:$('covidVaccine').value,chapter:$('covidChapter').value});
    state.speed=state.phase==='playing'?1:0;suspendedSpeed=0;tab='map';last=0;accumulator=0;
    $('app').hidden=true;$('app').style.display='none';root.hidden=false;
    root.innerHTML=`<div class="cv-shell"><header class="cv-head"><div><div class="cv-eyebrow">历史背景策略模拟 / COVID-19</div><h1>${state.chapter==='winter'?'中国 · 年末波次':'新冠纪事'}</h1><p>${state.role==='pathogen'?'病原体视角 · 社会按疫情自动防控':'防控视角 · 管理'+e(state.cs[state.origin].name)+'，其余地区自动响应'}</p></div><div class="cv-head-actions"><span class="cv-pill">病程约束版 · v5</span><button id="cvExit">保存并返回预设</button></div></header><div id="cvSummary" class="cv-summary"></div><div class="cv-progress"><i id="cvProgress"></i></div><div id="cvEnd" hidden></div>
      <nav class="cv-tabs" role="tablist" aria-label="新冠场景面板"><button role="tab" id="cvTab-map" aria-controls="cvPanel-map" data-tab="map">疫情地图</button><button role="tab" id="cvTab-disease" aria-controls="cvPanel-disease" data-tab="disease">传播与病程</button><button role="tab" id="cvTab-actions" aria-controls="cvPanel-actions" data-tab="actions">${state.role==='pathogen'?'病原体策略':'地区防控'}</button><button role="tab" id="cvTab-sources" aria-controls="cvPanel-sources" data-tab="sources">校准与史料</button></nav>
      <div data-cv-panel="map" id="cvPanel-map" role="tabpanel" aria-labelledby="cvTab-map"><div class="cv-layout"><div><section class="cv-card cv-map-card"><div class="cv-map-head"><h2>世界疫情 · 背景模拟</h2><span class="cv-muted" id="cvVariant"></span></div><div class="cv-map-legend"><span><i class="cv-low"></i>低流行</span><span><i></i>当前感染较高</span><span><i class="cv-selection"></i>选中地区</span></div><canvas id="cvMap" aria-label="世界疫情地图；可使用下方搜索和地区列表选择国家">请使用地区列表查看疫情。</canvas><div class="cv-map-caption">颜色表示本局感染比例。中国年末篇章使用数据拟合；其他地区的起始免疫和传播是背景假设，不能当作全球历史重现。可搜索地区。</div></section>${window.CovidChinaView.panel()}<section class="cv-card"><h2>全球当前感染 · 背景模拟 · 每周记录</h2><div id="cvChart"></div></section><section class="cv-card"><h2>疫情与历史记录</h2><ol id="cvNews" class="cv-news" aria-label="疫情记录"></ol></section></div><aside><section class="cv-card"><h2>地区观察</h2><div class="cv-search"><input id="cvSearch" placeholder="搜索地区" aria-label="搜索地区"><select id="cvCountry" aria-label="选择地区"></select></div><div id="cvRegion"></div></section><section class="cv-card"><h2>社会响应</h2><div id="cvResponse"></div></section></aside></div></div>
      <div data-cv-panel="disease" id="cvPanel-disease" role="tabpanel" aria-labelledby="cvTab-disease" hidden></div><div data-cv-panel="actions" id="cvPanel-actions" role="tabpanel" aria-labelledby="cvTab-actions" hidden></div><div data-cv-panel="sources" id="cvPanel-sources" role="tabpanel" aria-labelledby="cvTab-sources" hidden>${references()}</div></div>
      <footer class="cv-toolbar"><div class="cv-clock"><b id="cvDate"></b><span id="cvClockHint"></span></div><div class="cv-speeds" aria-label="模拟速度"><button data-speed="0" aria-label="暂停">Ⅱ</button><button data-speed="1">1×</button><button data-speed="4">4×</button><button data-speed="14">14×</button></div></footer><div class="cv-toast" id="cvToast" role="status" hidden></div>`;
    populateCountries();renderActions();bind();render();root.scrollTop=0;$('cvTab-map').focus();save();
    toast('时间已自动运行。可随时暂停决策或调整倍速；传播、病程与社会响应每天联动。');
  }
  function populateCountries(){
    const q=$('cvSearch').value.trim().toLowerCase();const matches=state.cs.filter(c=>(c.name+(c.name==='格陵兰'?'格陵兰岛 greenland':'')).toLowerCase().includes(q));
    $('cvCountry').innerHTML=matches.length?matches.map(c=>`<option value="${c.id}" ${c.id===state.selected?'selected':''}>${e(c.name)}${c.id===state.origin?' · 起始地区':''}</option>`).join(''):'<option value="">没有匹配地区</option>';
    if(matches.length&&!matches.some(c=>c.id===state.selected)){state.selected=matches[0].id;render();}
  }
  function bind(){
    $('cvExit').onclick=()=>{state.speed=0;save();root.hidden=true;$('app').hidden=false;$('app').style.display='';window.dispatchEvent(new Event('resize'));hasSave();launch.focus();};
    root.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;renderActions();render();});
    root.querySelectorAll('[data-speed]').forEach(b=>b.onclick=()=>{state.speed=state.phase==='ended'?0:Number(b.dataset.speed);accumulator=0;last=performance.now();render();});
    $('cvChinaMetric').onchange=()=>window.CovidChinaView.render(state);
    $('cvSearch').oninput=populateCountries;
    $('cvCountry').onchange=ev=>{if(ev.target.value==='')return;state.selected=Number(ev.target.value);renderActions();render();};
    $('cvMap').onclick=ev=>{const canvas=$('cvMap'),box=canvas.getBoundingClientRect(),ctx=canvas.getContext('2d');const x=(ev.clientX-box.left)*canvas.width/box.width,y=(ev.clientY-box.top)*canvas.height/box.height;ctx.save();ctx.setTransform(1,0,0,1,0,0);for(let i=paths.length-1;i>=0;i--){if(ctx.isPointInPath(paths[i],x,y,'evenodd')){state.selected=i;$('cvSearch').value='';populateCountries();renderActions();render();break;}}ctx.restore();};
    root.addEventListener('click',handleAction);
    root.addEventListener('change',handlePolicy);
  }
  function handleAction(ev){
    const b=ev.target.closest('button');if(!b)return;
    if(b.dataset.node){if(sim.buy(state,b.dataset.node)){renderActions();render();save();toast('策略已生效；后续新增病例会反映变化。');}}
    if(b.dataset.invest){if(sim.invest(state,state.origin,b.dataset.invest)){renderActions();render();save();}}
    if(b.id==='cvAgain'){root.removeEventListener('click',handleAction);root.removeEventListener('change',handlePolicy);enter(false);}
  }
  function handlePolicy(ev){if(ev.target.dataset.policy){sim.setPolicy(state,state.origin,ev.target.dataset.policy,ev.target.value==='auto'?null:ev.target.value==='on');save();toast('已设置，下一个模拟日执行。');}}
  function metric(label,value,sub=''){return `<div><span>${label}</span><b>${value}</b>${sub?`<div class="cv-muted">${sub}</div>`:''}</div>`;}
  function meter(n){return `<div class="cv-meter"><i style="width:${Math.min(100,Math.max(0,n*100))}%"></i></div>`;}
  function render(){
    if(!state||root.hidden)return;
    const c=state.cs[state.selected],all=state.chapter==='winter'?[state.cs.find(x=>x.china)]:state.cs,day=state.day;
    const scope={active:all.reduce((a,c)=>a+c.active,0),dead:all.reduce((a,c)=>a+c.dead,0),pop:all.reduce((a,c)=>a+c.pop,0)};
    const newCases=all.reduce((a,c)=>a+c.newCases,0),vaccinated=all.reduce((a,c)=>a+c.vaccinated,0);
    $('cvSummary').innerHTML=[[state.chapter==='winter'?'中国当前感染':'当前感染',num(scope.active),'含潜伏、无症状与住院'],['今日新增',num(newCases),'模拟感染 ≠ 通报病例'],['累计死亡',num(scope.dead),'本局全感染死亡模型，非在院通报'],['完成基础接种',pct(vaccinated/scope.pop),'保护延迟起效并逐渐衰减'],[state.role==='pathogen'?'策略点数':'防控预算',Math.floor(state.role==='pathogen'?state.points:state.budget),state.role==='pathogen'?'用于场景策略节点':'仅承担起始地区政策费用']].map(([a,b,d],i)=>`<div class="cv-stat ${i===2?'cv-alert':''}"><span>${a}</span><b>${b}</b><small>${d}</small></div>`).join('');
    $('cvDate').textContent=sim.dateOf(day);$('cvClockHint').textContent=state.phase==='ended'?'历史时间窗已结束':(state.speed?'运行中 · '+state.speed+' 天/秒':'已暂停 · 可查看与决策');$('cvProgress').style.width=(day-state.startDay)/(state.endDay-state.startDay)*100+'%';
    root.querySelectorAll('[data-speed]').forEach(b=>{b.classList.toggle('cv-on',Number(b.dataset.speed)===state.speed);b.setAttribute('aria-pressed',String(Number(b.dataset.speed)===state.speed));b.disabled=state.phase==='ended';});
    root.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.tab===tab)));root.querySelectorAll('[data-cv-panel]').forEach(p=>p.hidden=p.dataset.cvPanel!==tab);
    $('cvVariant').textContent=state.variant+' · '+state.ever+' / '+state.cs.length+' 地区';
    const beds=c.g.reduce((a,g)=>a+g.h,0),icu=c.g.reduce((a,g)=>a+g.c,0);
    $('cvRegion').innerHTML=`<h3>${e(c.name)} <span class="cv-muted">人口 ${num(c.pop)}</span></h3><div class="cv-metrics">${metric('当前感染',num(c.active))}${metric('近期通报中的活跃病例',num(c.reported))}${metric('累计感染人次',num(c.total))}${metric('累计死亡',num(c.dead))}${metric('普通住院 / 床位',num(beds)+' / '+num(c.beds),meter(beds/c.beds))}${metric(state.chapter==='winter'&&c.china?'重症 / 重症容量':'危重 / ICU',num(icu)+' / '+num(c.icu),meter(icu/c.icu))}${metric('本局有效 R 近似',c.rEffective.toFixed(2))}${metric('基础接种完成',pct(c.coverage))}${metric('模型防重症保护',pct(c.severeProtection))}</div><p class="cv-muted">${c.overload>1?'医疗容量超载，危重转归风险上升。':'住院与 ICU 分开计算，疫苗不会即时清除感染。'}</p>`;
    const active=sim.policies.filter(p=>c.pol[p.id]);
    $('cvResponse').innerHTML=`<div class="cv-metrics">${metric('口罩库存',num(c.stock)+' 只')}${metric('口罩日产',num(c.production)+' 只')}${metric('零售需求满足',pct(c.maskSupply))}${metric('医护 PPE 供给',pct(c.medicalPPE))}${metric('居家隔离',num(c.iso))}${metric('停课 / 居家办公',c.schoolDays+' / '+c.remoteDays+' 天')}${metric('社会产出指数',c.economy.toFixed(0)+'/100')}${metric('教育连续性指数',c.education.toFixed(0)+'/100')}</div><p class="cv-muted">${c.shortage?'口罩供不应求：倡议效果受缺货限制。':'供需按日结算；抢购增加需求，扩产提高供给。'}</p><h3>健康码 · ${c.pol.codes?'查验中':'当前不查验'}</h3><div class="cv-code-row"><span><b>红 ${num(c.red)}</b></span><span class="cv-yellow">黄 ${num(c.yellow)}</span><span class="cv-green">${c.pol.codes?'绿 '+num(Math.max(0,c.pop-c.dead-c.red-c.yellow)):'不生成颜色统计'}</span></div><p class="cv-muted">${c.china?'行政风险标记，包含约 '+num(c.falseFlags)+' 人的模型误标；绿码不等于无感染。':'此地区不使用中国健康码制度。'} 出行风险限制与临床隔离分开计算。</p><div class="cv-tagline">${active.map(p=>`<span>${p.name}</span>`).join('')||'<span>尚未启动强化措施</span>'}</div>`;
    $('cvNews').innerHTML=state.news.slice(0,18).map(n=>`<li><time>${sim.dateOf(n.day)}</time><strong>${e(n.title)}</strong><p>${e(n.text)}</p></li>`).join('');
    chart();window.CovidChinaView.render(state);if(tab==='map')drawMap();if(tab==='disease')renderDisease();if(tab==='actions')updateActionStatus();if(tab==='sources')renderCalibration();
    if(state.phase==='ended')renderEnd();else $('cvEnd').hidden=true;
  }
  function chart(){const data=state.history.length?state.history:[{day:state.startDay,active:state.active}],max=Math.max(1,...data.map(x=>x.active));const points=data.map(x=>`${((x.day-state.startDay)/(state.endDay-state.startDay)*600).toFixed(1)},${(100-x.active/max*92).toFixed(1)}`).join(' ');$('cvChart').innerHTML=`<svg class="cv-chart" viewBox="0 0 600 110" role="img" aria-label="当前感染趋势，已记录 ${data.length} 个点，峰值 ${num(max)}"><path d="M0 100H600" stroke="#43575d"/><polyline points="${points}" fill="none" stroke="#a8d4b9" stroke-width="2"/></svg><div class="cv-chart-label"><span>${sim.dateOf(state.startDay)}</span><span>纵轴峰值 ${num(max)}</span><span>${sim.dateOf(state.endDay)}</span></div>`;}
  function drawMap(){
    const canvas=$('cvMap'),dpr=Math.min(2,devicePixelRatio||1),w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
    const W=Math.round(w*dpr),H=Math.round(h*dpr);canvas.width=W;canvas.height=H;const ctx=canvas.getContext('2d');
    const project=(lon,lat)=>[(lon+180)/360*W,(84-Math.max(-60,Math.min(84,lat)))/144*H];paths=[];
    MAPDATA.countries.forEach((country,i)=>{const path=new Path2D();for(const ring of country.r){let prev=null;ring.forEach(([lon,lat],j)=>{const [x,y]=project(lon,lat);if(j===0||prev!==null&&Math.abs(lon-prev)>180)path.moveTo(x,y);else path.lineTo(x,y);prev=lon;});path.closePath();}paths.push(path);const c=state.cs[i],heat=Math.min(1,Math.log10(1+c.active/c.pop*1e5)/3.5);ctx.fillStyle=`rgb(${Math.round(51+heat*149)},${Math.round(78+heat*30)},${Math.round(76+heat*2)})`;ctx.fill(path,'evenodd');ctx.strokeStyle=i===state.selected?'#e9f6df':'#172b33';ctx.lineWidth=i===state.selected?2.2*dpr:.6*dpr;ctx.stroke(path);});
    const country=MAPDATA.countries[state.selected],[x,y]=project(...country.c);ctx.fillStyle='#e5efdc';ctx.beginPath();ctx.arc(x,y,3*dpr,0,Math.PI*2);ctx.fill();ctx.font=`${11*dpr}px sans-serif`;ctx.textAlign=x>W*.8?'right':'left';ctx.fillText(country.n,x+(x>W*.8?-7:7)*dpr,Math.max(14*dpr,y-7*dpr));
  }
  function renderDisease(){
    const c=state.cs[state.selected],sum=k=>c.g.reduce((a,g)=>a+g[k],0),flows=[['e','潜伏阶段','尚未进入主要传播期'],['p','症状前阶段','已能传播，可能尚未察觉'],['a','无症状感染','仍可传播，检测可能漏检'],['m','轻症 / 有症状','可有发热、干咳、疲乏、咽痛'],['hWaiting1','待入院阶段一','症状后按风险转诊；并非全部住院'],['hWaiting2','待入院阶段二','病程与就医延迟共同影响床位需求'],['h','住院','部分病例发展为肺炎、呼吸困难'],['c',state.chapter==='winter'&&c.china?'重症 / 危重':'危重','重症监护与呼吸支持需求'],['r','康复保护',state.chapter==='winter'?'短窗口参考情景暂不含再感染':'保护随时间减弱，可再次感染'],['d','死亡','由危重转归计算，非即时致死']];
    const routes=Object.entries(c.routes),max=Math.max(1,...routes.map(x=>x[1])),labels={household:'家庭接触',school:'校园接触',work:'办公接触',community:'社区接触'};
    $('cvPanel-disease').innerHTML=`<div class="cv-hint">观察地区：${e(c.name)}。在「疫情地图」中可切换地区。症状分支是概率转归；接种、医疗资源和年龄风险共同作用。</div><div class="cv-layout"><section class="cv-card"><h2>病程发展 · ${state.chapter==='winter'&&!c.china?calibration.phenotype('omicron').name:state.variant}</h2><div class="cv-flow">${flows.map(([k,title,desc])=>`<div><span>${title}</span><b>${num(sum(k))}</b><small>${desc}</small></div>`).join('')}</div><p class="cv-muted">潜伏后分为持续无症状，或症状前 → 有症状；之后按风险进入康复、住院与危重分支。不是人人依次经历全部阶段。嗅味觉异常、胃肠症状等未单独分舱；本版不模拟长期后遗症。</p></section><div><section class="cv-card"><h2>今日感染的接触场景贡献</h2>${routes.map(([k,n])=>`<div class="cv-route"><span>${labels[k]}</span>${meter(n/max)}<b>${num(n)}</b></div>`).join('')}<p class="cv-muted">居家隔离减少外出，但并不等于家庭零接触；综合接触限制采用接触调查的整体下降，不再次叠加停课和办公折扣。</p></section><section class="cv-card"><h2>传播途径 · 游戏分摊</h2><div class="cv-metrics">${metric('呼吸颗粒 / 空气',num(c.transmission.air))}${metric('近距离直接接触',num(c.transmission.close))}${metric('污染表面接触',num(c.transmission.surface))}</div><p class="cv-muted">呼吸传播为主；通风和口罩作用不同。表面途径保留较低游戏权重。这里的比例不是流行病学研究结论，不含水源、蚊虫或牲畜传播升级。</p></section></div></div>`;
  }
  function renderActions(){
    if(!state||!$('cvPanel-actions'))return;
    if(state.role==='pathogen'){
      $('cvPanel-actions').innerHTML=`<p class="cv-hint">文献参考机制已经自动运行。购买以下虚构策略会偏离校准基线；发热会帮助发现病例，严重病程会增加社会防控。各地措施与疫苗自动运行。</p><div class="cv-node-grid">${sim.nodes.map(n=>`<article class="cv-node ${state.owned.includes(n.id)?'cv-node-owned':''}"><small>${n.branch} · 游戏修正</small><h3>${n.name}</h3><p>${n.desc}</p><button data-node="${n.id}"></button></article>`).join('')}</div>`;
    }else{
      const c=state.cs[state.origin];
      $('cvPanel-actions').innerHTML=`<div class="cv-hint">管理地区：${e(c.name)}。自动响应可逐项覆盖，政策每天扣除预算；预算耗尽会暂停检测、支持与接种。其他地区保持自动防控。控制项显示的是计划，下一天执行。</div><div class="cv-card"><h2>投入与医疗保障</h2><p class="cv-muted">收入 = 1.3 × 社会产出比例 / 天。持续费用显示在每项政策下，保留预算应对后续波次。</p><div class="cv-preset-actions"><button data-invest="factory">扩建口罩产线 · 18</button><button data-invest="hospital">扩充床位与 ICU · 24</button></div><p id="cvInvestmentState" class="cv-muted"></p></div><div class="cv-policies">${sim.policies.map(p=>`<div class="cv-policy"><b>${p.name}</b><span id="cvPolicy-${p.id}"></span><p>${p.desc} 持续成本 ${p.cost} / 天。</p><select data-policy="${p.id}" aria-label="${p.name}"><option value="auto" ${c.manual[p.id]==null?'selected':''}>自动响应</option><option value="on" ${c.manual[p.id]===true?'selected':''}>主动启用</option><option value="off" ${c.manual[p.id]===false?'selected':''}>主动停用</option></select></div>`).join('')}</div>`;
    }
    updateActionStatus();
  }
  function updateActionStatus(){
    if(state.role==='pathogen')root.querySelectorAll('[data-node]').forEach(b=>{const n=sim.nodes.find(n=>n.id===b.dataset.node),owned=state.owned.includes(n.id),locked=n.requires&&!state.owned.includes(n.requires);b.disabled=owned||locked||state.points<n.cost||state.phase==='ended';b.textContent=owned?'已生效':locked?'需要：'+sim.nodes.find(x=>x.id===n.requires).name:'启用 · '+n.cost+' 点';});
    else{const c=state.cs[state.origin];sim.policies.forEach(p=>{const item=$('cvPolicy-'+p.id);if(item)item.textContent=c.pol[p.id]?'执行中':'未执行';});const b=$('cvInvestmentState');if(b)b.textContent=`产线扩建 ${c.productionLevel}/4 · 医疗扩建 ${c.capacityLevel}/4 · 当前预算 ${state.budget.toFixed(1)}`;root.querySelectorAll('[data-invest]').forEach(b=>{const fac=b.dataset.invest==='factory';b.disabled=state.phase==='ended'||state.budget<(fac?18:24)||(fac?c.productionLevel:c.capacityLevel)>=4;});root.querySelectorAll('[data-policy]').forEach(el=>el.disabled=state.phase==='ended');}
  }
  function renderEnd(){
    const c=state.cs[state.origin];$('cvEnd').hidden=false;$('cvEnd').className='cv-card cv-end';
    const score=Math.round(Math.max(0,Math.min(100,c.economy*.3+c.education*.2+Math.max(0,1-c.dead/c.pop*200)*40+c.coverage*10)));
    $('cvEnd').innerHTML=`<div class="cv-eyebrow">${sim.dateOf(state.startDay)}—${sim.dateOf(state.endDay)} · 本局完成</div><h2>疫情纪事已记录</h2><p class="cv-muted">${state.role==='response'?'防控综合评分 '+score+' / 100（游戏评分）':'传播覆盖 '+state.ever+' / '+state.cs.length+' 地区 · 已启用 '+state.owned.length+' 项策略'}。历史时间窗结束，不代表现实疫情结束。</p><div class="cv-metrics">${metric(state.chapter==='winter'?'中国累计感染人次':'全球累计感染人次',num(state.chapter==='winter'?c.total:state.total))}${metric(state.chapter==='winter'?'中国累计死亡（模型）':'全球累计死亡',num(state.chapter==='winter'?c.dead:state.dead))}${metric(e(c.name)+'完成基础接种',pct(c.coverage))}${metric(e(c.name)+'社会产出 / 教育',c.economy.toFixed(0)+' / '+c.education.toFixed(0))}</div><p class="cv-muted">可以继续查看各地区、历史记录和参数。再次开始会覆盖这个场景的存档。</p><button id="cvAgain">再玩一局</button>`;
  }
  launch.onclick=()=>{if(!resume.hidden&&!window.confirm('开始新冠场景会覆盖该场景的已有存档。继续吗？'))return;root.removeEventListener('click',handleAction);root.removeEventListener('change',handlePolicy);enter(false);};
  resume.onclick=()=>{root.removeEventListener('click',handleAction);root.removeEventListener('change',handlePolicy);enter(true);};
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&state&&!root.hidden){suspendedSpeed=state.speed;state.speed=0;accumulator=0;save();}else if(state&&!root.hidden){state.speed=state.phase==='playing'?suspendedSpeed:0;suspendedSpeed=0;last=performance.now();render();}});
  window.addEventListener('pagehide',()=>{if(state&&!root.hidden){state.speed=0;save();}});
  window.addEventListener('resize',()=>{if(state&&!root.hidden&&tab==='map')drawMap();});
  function frame(now){
    if(state&&!root.hidden&&!document.hidden){const delta=last?Math.min((now-last)/1000,.25):0;last=now;accumulator+=delta*state.speed;let changed=false;while(accumulator>=1&&state.phase==='playing'){sim.step(state);accumulator--;changed=true;}if(changed){render();if(now-lastSave>5000||state.phase==='ended')save();}}
    else last=now;requestAnimationFrame(frame);
  }
  hasSave();requestAnimationFrame(frame);
})();
