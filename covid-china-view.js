/* Presentation only: historical observations never overwrite live compartments. */
(function(root){
 'use strict';
 const D=root.CovidChinaData,F=root.CovidChinaFit,S=root.CovidSim;
 const names={infections:'每日新增感染（模型）',reported:'新增报告病例',pcr:'核酸检测阳性率',antigen:'抗原检测阳性率',hospital:'在院人数',severe:'在院重症人数',hospitalDeaths:'每日在院相关死亡',cumulativeHospitalDeaths:'累计在院相关死亡',surveySymptomatic:'调查：有症状',surveyRecovered:'调查：已康复'};
 const rate=k=>['pcr','antigen','surveySymptomatic','surveyRecovered'].includes(k);
 const num=n=>n>=1e8?(n/1e8).toFixed(2)+'亿':n>=1e4?(n/1e4).toFixed(1)+'万':Math.round(n).toLocaleString('zh-CN');
 const fmt=(k,n)=>rate(k)?(n*100).toFixed(1)+'%':num(n);
 const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function panel(){return `<section id="cvChinaCompare" class="cv-card"><div class="cv-map-head"><h2>中国 · 年末波次</h2><select id="cvChinaMetric" aria-label="中国疫情对照指标">${['pcr','hospital','severe','hospitalDeaths','antigen','infections'].map(k=>`<option value="${k}">${names[k]}</option>`).join('')}</select></div><div id="cvChinaPlot"></div><div id="cvChinaStatus" class="cv-muted"></div><p id="cvChinaObservationHint" class="cv-muted" hidden></p><p class="cv-muted">绿线随本局自动运行；橙点为历史对照，空心点为回顾留出数据。历史点包含未来日期，用于比较；历史阳性率及住院人数不会覆盖本局结果。抗原观测模型以当日真实上传检测量为采样条件。检测阳性率、真实感染、在院存量与在院死亡使用不同口径。</p></section>`;}
 function chart(s,key='pcr'){
  const rows=D.records.filter(r=>r.metric===key),live=s.chinaHistory||[],max=Math.max(1e-6,...rows.map(r=>r.value),...live.map(r=>r[key]));
  const x=d=>50+(d-s.startDay)/(Math.max(s.endDay,s.day)-s.startDay)*580,y=v=>174-v/max*150;
  const points=live.map(r=>`${x(r.day).toFixed(2)},${y(r[key]).toFixed(2)}`).join(' ');
  return `<svg class="cv-wave-chart" viewBox="0 0 650 210" role="img" aria-label="中国${names[key]}：本局 ${live.length} 日，对照 ${rows.length} 个观测点"><path d="M50 24V174H630" stroke="#53676d" fill="none"/>${[0,.5,1].map(n=>`<text x="45" y="${y(max*n)+4}" text-anchor="end">${fmt(key,max*n)}</text>`).join('')}<path d="M${x(s.day)} 24V174" stroke="#698a7a" stroke-dasharray="3 4"/><polyline points="${points}" fill="none" stroke="#acdabc" stroke-width="2.5"/>${rows.map(r=>`<circle cx="${x(S.dayOf(r.date))}" cy="${y(r.value)}" r="3" fill="${r.split==='holdout'?'#17242c':'#e7aa78'}" stroke="#e7aa78"><title>${r.date} · ${fmt(key,r.value)} · ${r.split==='train'?'拟合点':'回顾留出点'}</title></circle>`).join('')}<text x="50" y="198">${S.dateOf(s.startDay)}</text><text x="630" y="198" text-anchor="end">${S.dateOf(Math.max(s.endDay,s.day))}</text></svg>`;
 }
 function render(s){
  const panel=document.getElementById('cvChinaCompare');if(!panel)return;panel.hidden=s.chapter!=='winter';if(panel.hidden)return;
  document.getElementById('cvChinaPlot').innerHTML=chart(s,document.getElementById('cvChinaMetric').value);
  const last=s.chinaHistory.at(-1),c=s.cs.find(c=>c.china);
  const hint=document.getElementById('cvChinaObservationHint');hint.hidden=document.getElementById('cvChinaMetric').value!=='antigen';
  if(!hint.hidden){const sample=root.CovidChinaWave.antigenSampling(s.day,c.pop);hint.textContent='抗原采样条件：'+num(sample.value)+' 份上传检测 · '+(sample.kind==='observed'?'当日历史记录':sample.kind==='last'?sample.date+' 最近记录沿用':'此日前无记录，使用参考量')+'。这是自愿上传人群的阳性率估计，不能当作全国感染率。';}
  document.getElementById('cvChinaStatus').textContent=(last?`本局中国：今日感染 ${num(last.infections)} · 在院 ${num(last.hospital)} · 重症 ${num(last.severe)} · 今日在院相关死亡估计 ${num(last.hospitalDeaths)}。 `:'疫情已自动运行，首日结束后绘制本局曲线。 ')+(s.waveChanged||c?.vaccineProduct!=='coronavac'?'当前为玩家调整情景，走势可以偏离历史。':'当前为参考情景，日期变化会自动调整社会响应。');
 }
 function references(){
  const p=F.parameters;
  const error=(key,n)=>rate(key)?(n*100).toFixed(2)+' 个百分点':(n*100).toFixed(2)+'%';
  const comparison=`<h3>本次修正 · 相同留出日期前后对比</h3><p class="cv-muted">${esc(F.comparison.note)}</p><div class="cv-table-wrap"><table class="cv-table"><thead><tr><th>指标 / 日期</th><th>上一版</th><th>当前版</th></tr></thead><tbody>${F.comparison.metrics.filter(r=>['antigen','hospital'].includes(r.metric)).map(r=>`<tr><td>${names[r.metric]} · ${r.n} 点<br>${r.dates[0]}—${r.dates.at(-1)}</td><td>${error(r.metric,rate(r.metric)?r.previousRMSE:r.previousRelativeRMSE)}</td><td>${error(r.metric,rate(r.metric)?r.currentRMSE:r.currentRelativeRMSE)}</td></tr>`).join('')}</tbody></table></div><p>抗原保留 1 月 9—23 日作回顾插值核对，1 月 30 日与 2 月 6 日用于校准。住院 1 月 30 日和 2 月 6 日均未进入拟合目标。</p><h3>尾部端点逐项核对</h3><div class="cv-table-wrap"><table class="cv-table"><thead><tr><th>日期 / 指标</th><th>真实通报</th><th>上一版</th><th>历史参考 / 用途</th></tr></thead><tbody>${F.endpointComparison.map(r=>`<tr><td>${r.date}<br>${names[r.metric]}</td><td>${fmt(r.metric,r.observed)}</td><td>${fmt(r.metric,r.previous)}</td><td>${fmt(r.metric,r.current)}<br>${r.split==='train'?'校准点':'回顾留出'}</td></tr>`).join('')}</tbody></table></div><p class="cv-muted">2 月 6 日在院仍高于通报约 39%，抗原仍高于通报；1 月 30 日抗原误差较旧版变大。此次改善不代表所有端点都更准，两个抗原端点也不是独立验证。</p>`;
  const parameters=[
   ['住院队列真实分位数（Q1 / 中位数 / Q3）','8 / 11 / 16 天','上海同期 1,132 名混合住院患者；893 出院、204 死亡、35 仍住院，不能冒充全国普通病房完整分布。'],
   ['游戏实际恢复时长分位数',F.duration.quantiles.map(q=>q.model.toFixed(2)).join(' / ')+' 天','按研究入院窗口内本局入院量加权，追踪后续出院；以真实分位数软约束，不把中位数当平均值。'],
   ['恢复时长均值（模型）',F.duration.meanApprox.toFixed(2)+' 天','由逐日生存概率计算的有限窗口近似；取消原来独立的60天长程均值。'],
   ['住院基础分布 / 未加速支路',`${p.wardMedian.toFixed(2)} 天 / σ ${p.wardSigma.toFixed(3)} / ${(p.hospitalLongShare*100).toFixed(1)}%`,'对数正态基础分布中位数；经过日期相关出院响应后才得到上列实际分位数。分布形状与支路比例为假设/拟合，非直接实测。'],
   ['出院风险倍率 / 过渡时间',`${p.dischargeSpeed.toFixed(2)} 倍 / ${p.dischargeTransition.toFixed(1)} 天`,'1月6日后逐步变化；两项达到搜索上界，仍不可独立识别为政策疗效。入院、出院及床位占用都在每日模拟中真实结算。'],
   ['抗原小样本配对检测','约第5.86天 25/28；第17.57天 0/28','采用平滑检测概率核，早期Omicron向年末亚型迁移；零阳性样本不等于普遍零阳性。'],
   ['首检参与衰减 / 上报延迟尺度',`${p.antigenDuration.toFixed(2)} / ${p.antigenReportDays.toFixed(2)} 天`,'这是观测行为参数，不能解释为病毒传染期。检测概率、首检与复测/延迟上传分开计算。'],
   ['上报信号混合 / 延迟核阶段',`${(p.antigenReportShare*100).toFixed(1)}% / ${p.antigenReportShape}`,'各候选核只按训练损失选择；混合权重不是实测复测人数占比。'],
   ['采样量修正',p.antigenSampling.toFixed(3),'此次拟合到0边界，未识别额外检测量作用；不表示自愿上传没有选择偏倚。'],
   ['调整前 / 二十条后 / 新十条后 β',`${p.beta1.toFixed(3)} / ${p.beta2.toFixed(3)} / ${p.beta3.toFixed(3)} 每日`,'沿用上版传播参数，玩家政策仍改变传播与转归。'],
   ['在院死亡观测映射系数',p.deathCapture.toFixed(3),'沿用上版，不解释为实测漏报率。']];
  return `<section class="cv-card"><div class="cv-eyebrow">中国 2022—2023 · 病程约束 · v5</div><h2>年末波次：数据已经参与游戏计算</h2><p>默认从 2022-10-22 自动运行至 2023-02-06。使用 ${D.records.length} 个病例、检测阳性率、调查及临床观测点，其中 ${D.records.filter(r=>r.split==='holdout').length} 个保留作回顾检验。中国分为 ＜60、60—79、≥80 岁，接入真实接种总量和老年覆盖快照。其他国家为背景模拟。</p><p>${esc(F.method)} 这是本游戏的拟合，不是原论文模型的逐行复制。</p><p><a href="data/covid/china-wave/observations.json" target="_blank" rel="noopener">观测数据与逐条来源</a> · <a href="data/covid/china-wave/fit-report.json" target="_blank" rel="noopener">全部预测、参数与误差</a></p>${comparison}<div class="cv-table-wrap"><table class="cv-table"><thead><tr><th>参数</th><th>当前值</th><th>适用说明</th></tr></thead><tbody>${parameters.map(r=>`<tr>${r.map(x=>`<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div><h3>峰值时点：参考日期 / 模型日期</h3><ul>${F.peaks.map(r=>`<li>${names[r.metric]}：${r.referenceDate} / ${r.modelDate}（偏差 ${r.errorDays} 天）</li>`).join('')}</ul><h3>拟合与回顾留出误差</h3><p class="cv-muted">比例以百分点 RMSE 表示；人数以 RMSE ÷ 该组观测均值表示。抗原中段插值检验与住院尾部检验不能混称为未来预测。抗原仍有日间波动偏差；住院尾部检验点较少，不能外推为长期预测准确性。</p><div class="cv-table-wrap"><table class="cv-table"><thead><tr><th>指标</th><th>数据组 / 点数</th><th>误差</th></tr></thead><tbody>${F.metrics.map(r=>`<tr><td>${names[r.metric]}</td><td>${r.split==='train'?'拟合':'回顾留出'} / ${r.n}</td><td>${rate(r.metric)?(r.rmse*100).toFixed(2)+' 个百分点':(r.relativeRMSE*100).toFixed(2)+'%'}</td></tr>`).join('')}</tbody></table></div><ul>${F.limitations.map(x=>`<li>${esc(x)}</li>`).join('')}</ul><p>首波至 BA.2 的文献参数仍用于纪事篇章；以下通用表中的原始株 / BA.2 数值不会覆盖年末篇章的已拟合参数。</p><h3>实测病程约束与敏感性</h3><p>将分位数约束容差从0.03调整到0.10，模型中位数分别为 ${F.sensitivity.map(x=>x.quantiles[1].toFixed(2)).join(" / ")} 天，2月6日在院分别为 ${F.sensitivity.map(x=>num(x.hospitalFeb6)).join(" / ")}。这是指定权重的敏感性检查，不是统计置信区间。</p><ol class="cv-source-list"><li><a href="${F.clinicalEvidence.hospital.source}" target="_blank" rel="noopener">上海2022—2023住院时长队列</a></li><li><a href="${F.clinicalEvidence.hospitalCrossCheck.source}" target="_blank" rel="noopener">江苏老年重症队列（异质性核对）</a></li><li><a href="${F.clinicalEvidence.antigen.source}" target="_blank" rel="noopener">中国Omicron抗原配对检测研究</a></li><li><a href="${F.clinicalEvidence.tail.source}" target="_blank" rel="noopener">中疾控2月6日尾部通报</a></li><li><a href="${D.paper}" target="_blank" rel="noopener">Goldberg 等，Nature Communications 2023：放开后中国波次与作者公开数据</a></li><li><a href="https://www.chinacdc.cn/jksj/xgbdyq/202411/t20241112_302573.html" target="_blank" rel="noopener">中国疾控：全国疫情情况与临床峰值</a></li><li><a href="https://www.chinacdc.cn/jksj/xgbdyq/202411/t20241112_302570.html" target="_blank" rel="noopener">1 月 19 日在院人数与重症</a></li><li><a href="https://www.chinacdc.cn/jksj/xgbdyq/202411/t20241112_302572.html" target="_blank" rel="noopener">1 月 26 日在院人数与重症</a></li><li><a href="https://wjw.beijing.gov.cn/xwzx_20031/szyw2022/202301/t20230106_2893486.html" target="_blank" rel="noopener">十版诊疗方案：出院标准调整</a></li><li><a href="https://doi.org/10.1080/22221751.2022.2128435" target="_blank" rel="noopener">上海 BA.2 感染与重症、死亡风险研究</a></li><li><a href="https://www.ndcpa.gov.cn/jbkzzx/c100009/common/content/content_1656338349145526272.html" target="_blank" rel="noopener">2022-11-29 发布会：老年接种覆盖快照</a></li></ol></section>`;
 }
 function currentReferences(){
  const P=root.CovidPolicyFit;
  const rows=P.metrics.map(r=>`<tr><td>${names[r.metric]}</td><td>${r.split==='train'?'训练':'回顾留出'} · ${r.n}点</td><td>${rate(r.metric)?(r.rmse*100).toFixed(2)+'个百分点':(r.relativeRMSE*100).toFixed(2)+'% 相对RMSE'}</td></tr>`).join('');
  return `<section class="cv-card"><h2>历史参考基线 · 自动隔离机制与拟合</h2><p>${esc(P.method)}</p>
   <p>历史参考参数 β：${[P.parameters.beta1,P.parameters.beta2,P.parameters.beta3].map(x=>x.toFixed(3)).join(' / ')}。玩家新局从36例开始，传播基值采用首阶段β的55%，不随历史日期自动切换到暴发强度；跨地区输入由进化解锁。以下拟合误差属于历史参考基线，不是玩家曲线的误差。后期进化为虚构游戏规则，胜利要求人类灭绝。</p>
   <div class="cv-table-wrap"><table class="cv-table"><thead><tr><th>指标</th><th>训练／回顾留出</th><th>当前误差</th></tr></thead><tbody>${rows}</tbody></table></div>
   <p>${P.peaks.map(r=>`${names[r.metric]}峰值：${r.modelDate}，相差${r.errorDays}天`).join('；')}</p>
   <ul>${P.limitations.map(x=>`<li>${esc(x)}</li>`).join('')}</ul><a href="data/covid/china-wave/policy-fit-report.json" target="_blank" rel="noopener">当前完整参数、基线与误差</a></section>
   <details><summary>查看v5原校准档案（以下数字不代表当前版本）</summary>${references()}</details>`;
 }
 root.CovidChinaView={panel,render,references:currentReferences};
})(window);
