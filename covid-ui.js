/* Readouts embedded in the original data tab. No app, simulation or clock. */
(function(){
  'use strict';
  const evidence=window.CovidEvidence,calibration=window.CovidCalibration,report=window.CovidCalibrationReport,sim=window.CovidSim;
  const e=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const num=n=>n>=1e8?(n/1e8).toFixed(2)+'亿':n>=1e4?(n/1e4).toFixed(1)+'万':Math.round(n).toLocaleString('zh-CN');
  const pct=n=>(Math.max(0,n)*100).toFixed(1)+'%';
  const $=id=>document.getElementById(id);
  let current=null,signature='';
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

  function country(s,index){
    const c=s.covid.cs[index],hospital=c.g.reduce((a,g)=>a+g.h+g.c,0),critical=c.g.reduce((a,g)=>a+g.c,0);
    const rule=sim.isolationPolicy(s.covid.day,c.china);
    const policies=sim.policies.filter(p=>c.pol[p.id]).map(p=>p.id==='isolation'?rule.label:p.name).join('、')||'常规响应';
    return `<h4>${e(c.name)} · 新冠疫情</h4><div class="g"><span>当前感染 <b>${num(c.active)}</b></span><span>累计死亡（模型） <b>${num(c.dead)}</b></span><span>在院 <b>${num(hospital)}</b> · 重症 <b>${num(critical)}</b></span><span>今日感染 <b>${num(c.newCases)}</b> · 有效 R 约 <b>${c.rEffective.toFixed(2)}</b></span><span>口罩库存 <b>${num(c.stock)}</b> · 需求满足 <b>${pct(c.maskSupply)}</b></span><span>${c.shortage?'口罩短缺，防护受供应限制':'口罩按日产量与需求结算'}</span><span>${e(rule.label)}人数（模型） <b>${num(c.iso)}</b></span><span>停课 ${c.schoolDays} 天 · 居家办公 ${c.remoteDays} 天</span><span>健康码 ${c.pol.codes?'查验中 · 红 '+num(c.red)+' / 黄 '+num(c.yellow):'不查验'}</span><span class="country-condition">当前措施：${e(policies)}</span></div>`;
  }
  function hud(s){
    const v=s.covid,c=v.cs[v.origin],hospital=c.g.reduce((a,g)=>a+g.h+g.c,0);
    const values=[c.rEffective.toFixed(2),pct(hospital/Math.max(1,c.active)),pct(c.dead/Math.max(1,c.total))];
    const labels=['中国有效 R（模型）','中国当前感染中在院占比','中国累计感染人次死亡占比（模型）'];
    const notes=['含易感与自动防控的游戏模型近似；不是通报反演。','当日在院存量除以当前感染，既不是感染住院风险，也不是重症率。','本局累计全感染死亡除以累计感染人次；不是通报病例病死率。'];
    ['I','S','L'].forEach((k,i)=>{$('v'+k).textContent=values[i];const b=$('v'+k).closest('button');b.dataset.description=notes[i];b.querySelector('.sr-only').textContent=labels[i];b.setAttribute('aria-label',labels[i]+' '+values[i]);});
    $('pI').style.width=Math.min(100,c.rEffective*10)+'%';$('pS').style.width=Math.min(100,100*hospital/Math.max(1,c.active))+'%';$('pL').style.width=Math.min(100,100*c.dead/Math.max(1,c.total))+'%';
    $('covidHelp').hidden=false;$('classicHelp').hidden=true;
    $('cureLabel').textContent='解药研发';$('motherHealth').hidden=true;$('openingPressure').hidden=true;
    $('cureBar').style.width=s.cure+'%';$('curePct').textContent=s.cure.toFixed(1)+'%';$('demonHelp').hidden=true;
  }
  function render(s,index){
    current=s;const v=s.covid;v.selected=index;
    const section=$('covidData');section.hidden=false;
    Array.from($('dataview').children).forEach(el=>{if(el!==section&&el.id!=='upgradeObservations')el.hidden=true;});
    if(!section.dataset.mounted){
      section.dataset.mounted='1';
      section.innerHTML=`<h2>新冠场景 · 本局数据</h2><p id="cvGameDate"></p><p id="cvEndgameStatus"></p><p class="cv-muted">40项进化：15项传播、14项症状、11项能力。传播变异、免疫逃逸、致病变异均分三阶段；跨地区传播需要陆路、航空或海运进化。进化消耗同一份 DNA，社会自动采取措施。后期高致死能力为虚构游戏规则，不代表真实新冠。</p><label>查看地区 <select id="cvGameRegion" aria-label="查看新冠地区">${v.cs.map(c=>`<option value="${c.id}">${e(c.name)}</option>`).join('')}</select></label><div id="cvGameCountry" class="cv-card"></div><div id="cvGameDisease" class="cv-card"></div><div id="cvIsolationRules" class="cv-card"></div>${window.CovidChinaView.panel()}<details class="compact-details"><summary>本局进化与疫情通报</summary><ol id="cvGameNews"></ol></details><details class="compact-details"><summary>历史参考档案（不驱动本局接种）</summary><p>本局按游戏进化与解药竞速运行；下列疫苗与历史曲线只用于查阅原始校准背景，不是当前对局的拟合目标。</p>${references()}</details>`;
      $('cvGameRegion').addEventListener('change',()=>{current.covid.selected=Number($('cvGameRegion').value);signature='';render(current,current.covid.selected);});
      $('cvChinaMetric').addEventListener('change',()=>window.CovidChinaView.render(current.covid));
    }
    $('cvGameRegion').value=index;
    const sig=v.day+'|'+index+'|'+v.owned.join(',')+'|'+s.news.join('|');if(sig===signature)return;signature=sig;
    $('cvGameDate').textContent=sim.dateOf(v.day)+' · '+v.variant+' · '+(v.gameplay?'玩家挑战情景 · 36例开局／进化驱动传播':v.waveChanged?'已进化／有玩家事件，本局偏离参考情景':'未进化参考情景')+' · '+(v.day>v.endDay?'已超出历史资料窗口 · 游戏推演，继续至人类灭绝或传播消退':v.chapter==='winter'?'临床参考中国资料 · 传播与进化为游戏规则':'全球背景模拟');
    const tail=$('cvEndgameStatus');
    tail.hidden=!s.covidEndgame;
    if (!tail.hidden) {
      const deaths=v.cs.reduce((sum,c)=>sum+(c.dailyDeaths||0),0);
      tail.textContent='今日全球死亡约 '+Math.round(deaths).toLocaleString('zh-CN')+' 人。';
      if (!s.over && s.covidEndgame.quietDays) tail.textContent+=' 活动病例不足一人已持续 '+s.covidEndgame.quietDays+' 天。';
      else if (!s.over && s.covidEndgame.stalemateDays) tail.textContent+=' 已连续 '+s.covidEndgame.stalemateDays+' 天没有整人变化。持续60天将以僵持告终。';
      else if (!s.over && s.covidEndgame.dryDays>=7 && s.covid.owned.length<sim.nodes.length) tail.textContent+=' DNA不足时，每天自动补给，直到够买当前最贵的一项。';
    }
    $('cvGameCountry').innerHTML=country(s,index);
    const c=v.cs[index],sum=k=>c.g.reduce((a,g)=>a+g[k],0);
    $('cvGameDisease').innerHTML=`<h3>传播与病程</h3><p>潜伏 ${num(sum('e'))} → 症状前 ${num(sum('p'))} / 无症状 ${num(sum('a'))} → 有症状 ${num(sum('m'))} → 住院与重症 ${num(sum('h')+sum('c'))} → 康复 ${num(sum('r'))} / 死亡 ${num(sum('d'))}</p><p>今日呼吸颗粒传播 ${num(c.transmission.air)} · 近距离 ${num(c.transmission.close)} · 接触表面 ${num(c.transmission.surface)}。途径分配仍为模型假设。</p><p>解药研发 ${s.cure.toFixed(1)}% · 每天 ${(s.cureRate||0).toFixed(3)} 个百分点 · 医护防护用品供给 ${pct(c.medicalPPE)} · 医疗负荷 ${c.overload.toFixed(2)} 倍 · 社会产出 ${c.economy.toFixed(0)} / 教育 ${c.education.toFixed(0)}</p>`;
    const rule=sim.isolationPolicy(v.day,c.china);
    const isolationOpen=$('cvIsolationRules').querySelector('details')?.open;
    const iso=c.isolation,tot=q=>window.CovidIsolation.fields.reduce((n,k)=>n+q[k],0)-(q.voluntary?q.r:0);
    const names={tests:'核酸复查',positive:'未达解除阈值／阳性',negative:'达到阈值／阴性',releasedCases:'病例解除隔离资格',releasedContacts:'密接解除管理',policyReleased:'政策取消强制隔离',detected:'新纳入病例管理',transfers:'病情进展转院',admitted:'完成转院入院',discharged:'解除核酸出院等待'};
    $('cvIsolationRules').innerHTML=`<h3>隔离、复查与转院 · 自动执行</h3><p>${e(rule.caseRule)}</p><p>${e(rule.contactRule)}</p>${iso?`<div class="cv-management-stats"><p>居家／自我照护 ${num(iso.today.home)} · 集中隔离 ${num(iso.today.central)} · 早期医疗隔离 ${num(iso.today.medicalIsolation)}</p><p>在管密接 ${num(iso.today.contacts)} · 健康监测 ${num(iso.today.monitor)} · 转院途中 ${num(iso.today.awaitingTransfer)} · 临床恢复待核酸出院 ${num(iso.today.pcrHold)}</p><p>今日复查 ${num(iso.today.tests)} · 达阈值／阴性 ${num(iso.today.negative)} · 病例解除资格 ${num(iso.today.releasedCases)} · 密接解除 ${num(iso.today.releasedContacts)}</p><p>今日病情加重转院 ${num(iso.today.transfers)} · 完成入院 ${num(iso.today.admitted)}；累计转院 ${num(iso.cumulative.transfers)}</p></div><details><summary>查看隔离批次与模拟复查记录</summary><p>相同状态的人按批次加权计算，人数可以有小数；Ct为模拟值，不是真实患者化验单。每个批次保留起始日、双靶标复查和病程，阳性延长隔离，病情进展不等期满。</p><div class="cv-table-wrap"><table class="cv-table"><thead><tr><th>批次 / 人数</th><th>起始 / 已过天数</th><th>复查 N / ORF Ct</th><th>当前处置</th></tr></thead><tbody>${iso.cohorts.filter(q=>!q.released&&tot(q)>=.5).slice(-12).map(q=>`<tr><td>${q.type==='case'?'病例':'密接'} #${q.id}<br>${num(tot(q))}</td><td>${sim.dateOf(q.start)}<br>${v.day-q.start}天</td><td>${q.lastN===null?'尚未进行解除复查':q.lastN.toFixed(1)+' / '+q.lastORF.toFixed(1)}<br>${q.lastTest<0?'':sim.dateOf(q.lastTest)}</td><td>${q.voluntary?'自愿减少接触':q.place==='home'?'居家':q.place==='central'?'集中':q.place==='monitor'?'健康监测':'医疗隔离'}${q.hold>=.5?' · 等待出院复查':q.h>=.5?' · 部分在院':q.w1+q.w2>=.5?' · 部分正在转院':''}</td></tr>`).join('')}</tbody></table></div><ol>${iso.history.slice(0,12).map(x=>`<li>${sim.dateOf(x.day)} · ${e(names[x.kind]||x.kind)} ${num(x.n)} · ${e(x.note)}</li>`).join('')}</ol></details>`:'<p>其他地区沿用背景响应；中国批次政策不套用到其他国家。</p>'}<p>解除隔离与临床康复分别计算；集中隔离人数不当作重症床位。1月6日起取消出院核酸门槛，仍须临床恢复；1月8日起不再强制隔离或追踪新密接。</p><p class="cv-muted">复查日期与解除条件来自政策。转阴分布参考上海BA.2队列（首次阳性至连续两次达标中位12天、四分位8—15天），向其他时期迁移、Ct插值、每例追踪3名易感接触者与执行率仍是模型假设；不把Ct等同于传染性。</p><a href="${window.CovidIsolation.sources.shedding}" target="_blank" rel="noopener">转阴队列研究与端点</a> · ${rule.source?`<a href="${rule.source}" target="_blank" rel="noopener">当期政策来源</a>`:''}`;
    if(isolationOpen&&$('cvIsolationRules').querySelector('details'))$('cvIsolationRules').querySelector('details').open=true;
    $('cvGameNews').innerHTML=s.news.map(n=>`<li>${e(n)}</li>`).join('');
    window.CovidChinaView.render(v);
  }
  window.CovidGameUI={country,hud,render};
})();
