"""Deterministic bounded least squares against observations through the ACTUAL JS game engine.
Requires scipy (development only). Run from anywhere. Holdout records are NEVER in the loss.
Not a reproduction of the author's Bayesian fit; no invented confidence bands.
"""
import json,math,pathlib,subprocess,datetime,sys
import numpy as np
from scipy.optimize import least_squares
root=pathlib.Path(__file__).resolve().parents[1];data=json.loads((root/'data/covid/china-wave/observations.json').read_text())
proc=subprocess.Popen(['node',str(root/'scripts/china-wave-worker.mjs')],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
origin=datetime.date(2019,12,31)
def day(date):return (datetime.date.fromisoformat(date)-origin).days
calls=0
previous=json.loads((root/'data/covid/china-wave/previous-fit-v3.json').read_text())
base={}
def run(p):
 global calls
 calls+=1;proc.stdin.write(json.dumps({'parameters':p})+'\n');proc.stdin.flush();r=json.loads(proc.stdout.readline())
 if 'error' in r:raise RuntimeError(r['error'])
 if not r['valid']:raise ValueError('Invalid simulated state')
 return r
trans=['beta1','beta2','beta3','seed','asym','pcrDuration','pcrScale']
# This update targets observation and hospital-tail mechanisms. Preserve the
# published transmission coefficients rather than re-fit them to test outcomes.
base={key:previous['parameters'][key] for key in trans}
fixedClinical=['severeScale','criticalStay','preCritical','deathCapture','hospitalDelay']
base.update({key:previous['parameters'][key] for key in fixedClinical})
clinical=['hospitalScale','hospitalStay','hospitalLongShare','hospitalLongStay','dischargeSpeed']
cl0=[.25,12,.1,30,2];clLo=[.001,3.1,0,22,1];clHi=[5,21,.5,60,6]
clinrows=[r for r in data['records'] if r['split']=='train' and r['metric']=='hospital']
def clinicalLoss(t):
 p={**base,**dict(zip(clinical,t))};result=run(p);series={x['day']:x for x in result['series']};loss=[]
 for row in clinrows:
  actual=series[day(row['date'])][row['metric']];loss.append(math.log((actual+1)/(row['value']+1))/.12)
 # Smooth peak centroid around published peak dates, instead of a discontinuous argmax.
 for metric,date in [('hospital','2023-01-05')]:
  vals=np.array([x[metric] for x in result['series']]);weights=(vals/max(vals))**12
  center=sum(x['day']*w for x,w in zip(result['series'],weights))/sum(weights)
  loss.append((center-day(date))/2)
 return loss
starts=[cl0,[.3,6,.3,40,2],[.2,15,.3,40,4],[.3,10,.1,55,5]]
fits=[least_squares(clinicalLoss,start,bounds=(clLo,clHi),x_scale='jac',max_nfev=220,ftol=1e-9) for start in starts]
clin=min(fits,key=lambda fit:sum(fit.fun**2))
print('Clinical training objectives', [float(sum(f.fun**2)) for f in fits],flush=True)
base.update(dict(zip(clinical,clin.x)));base={k:float(v) for k,v in base.items()}
# Antigen: two observation-memory components and voluntary-testing selection.
# These are observation parameters, not viral infectious-period estimates.
antrows=[r for r in data['records'] if r['metric']=='antigen' and r['split']=='train']
antkeys=['antigenScale','antigenDuration','antigenSlowDuration','antigenSlowShare','antigenSampling']
def antLoss(t):
 series={x['day']:x for x in run({**base,**dict(zip(antkeys,t))})['series']}
 return [(series[day(r['date'])]['antigen']-r['value'])/.02 for r in antrows]
ant=least_squares(antLoss,[.9,1.2,12,.25,.15],bounds=([.001,1,6,0,0],[5,6,14,.8,2]),max_nfev=180,x_scale='jac')
base.update({k:float(v) for k,v in zip(antkeys,ant.x)})
result=run(base);series={x['day']:x for x in result['series']}
metrics=[]
for metric in sorted({r['metric'] for r in data['records']}):
 for split in ['train','holdout']:
  selected=[r for r in data['records'] if r['metric']==metric and r['split']==split]
  if not selected:continue
  err=[series[day(r['date'])][metric]-r['value'] for r in selected]
  rmse=math.sqrt(sum(e*e for e in err)/len(err));scale=sum(r['value'] for r in selected)/len(selected)
  metrics.append(dict(metric=metric,split=split,n=len(err),rmse=rmse,relativeRMSE=rmse/scale if scale else None))
peaks=[]
for metric,date in [('pcr','2022-12-25'),('hospital','2023-01-05'),('severe','2023-01-05'),('hospitalDeaths','2023-01-04')]:
 peak=max(result['series'],key=lambda r:r[metric]);peaks.append(dict(metric=metric,referenceDate=date,modelDate=str(origin+datetime.timedelta(days=peak['day'])),errorDays=peak['day']-day(date),value=peak[metric]))
rows=[{**r,'model':series[day(r['date'])][r['metric']],'residual':series[day(r['date'])][r['metric']]-r['value']} for r in data['records']]
report=dict(version=4,generated='2026-12-05',parameters=base,method='保留 v3 传播、重症与死亡参数，仅以训练组在院人数及峰值日期拟合普通住院短/长程恢复与周转变化。抗原以真实上传检测量为条件，用截至 1 月 8 日数据拟合快慢上报窗口与样本选择修正。调用实际游戏内核；留出端点不进入损失，属于条件回顾检验。',engineCalls=calls,metrics=metrics,peaks=peaks,observations=rows,baseline=result['series'],final=result['final'],limitations=['在线自报调查和图表数字化有偏差；未估计参数的统计置信区间。','2022 年末全国实际 IFR 无法仅由在院死亡识别；死亡观测覆盖系数与真实 IFR 相互混淆，不能将其解释为实测漏报率。','60–79 / 80+ 未接种 IFR 使用上海 BA.2 的 0.31% / 2.22%，向 BA.5.2 / BF.7 迁移仍不确定；<60 岁 0.002% 为情景代理。','重症年龄形状使用上海 ISR/IFR 比代理，整体比例、住院停留和重症停留按全国临床指标再拟合；不是每个参数都可独立识别。','11 月初接种年龄分布以 11 月 28 日快照按同期全国剂次人数缩放；接种日期、个体感染史与院外死亡分布未逐人建模。','抗原训练窗口从 12 月 22 日延长至 1 月 8 日；已标出旧留出改训练的点。新留出端点未进入损失，但残差用于结构选择，不能称为独立外部验证。','抗原率条件于真实自愿上传检测量；检测量在原数据中由数字化阳性人数与阳性率反推。分母误差与目标误差相关，检验不是未知未来采样量的预测。','抗原快慢窗口是观测记忆参数，含重复上传、滞后与人群选择；不能解释成病毒传染期。窗口触及优化边界，未识别个体持续阳性分布。','短程/长程住院混合是拟合的分布近似；长程均值达到 60 天上界，当前观测窗不足以独立识别该时长与比例，不能解释为实测住院分布。','2023-01-06 出院标准变化有官方来源，但 7 天过渡及周转倍率是拟合假设，不能将同期在院下降全部因果归于政策或治疗改进。','本次只拟合中国 2022 年末全国波次；其他地区及 2019 起始篇章仍为背景情景。'])
oldSeries={x['day']:x for x in previous['baseline']}
comparisons=[]
for metric in ['antigen','hospital','pcr','severe','hospitalDeaths']:
 selected=[r for r in data['records'] if r['metric']==metric and r['split']=='holdout']
 scale=sum(r['value'] for r in selected)/len(selected)
 before=math.sqrt(sum((oldSeries[day(r['date'])][metric]-r['value'])**2 for r in selected)/len(selected))
 after=next(m['rmse'] for m in metrics if m['metric']==metric and m['split']=='holdout')
 comparisons.append(dict(metric=metric,n=len(selected),dates=[r['date'] for r in selected],previousRMSE=before,currentRMSE=after,previousRelativeRMSE=before/scale,currentRelativeRMSE=after/scale))
report['comparison']=dict(previousVersion=3,previousCommit='90777bb',note='前后误差使用本版同一组留出日期；旧版 17 个抗原留出点已改为训练，不将训练改善冒充独立验证。采样量作为已知条件输入。',metrics=comparisons)
report['fitProtocol']=dict(frozen=trans+fixedClinical,clinicalTrainingDates=[r['date'] for r in clinrows],antigenTrainingEnd='2023-01-08',antigenTestInput='当日或最近一次真实上传检测量；无记录前为 150 万参考量',dischargeAnchorDate='2023-01-06',dischargeTransitionDays=7,dischargeSource='https://wjw.beijing.gov.cn/xwzx_20031/szyw2022/202301/t20230106_2893486.html',clinicalTrainingObjectives=[float(sum(f.fun**2)) for f in fits])
report['bounds']=[dict(parameter=k,value=base[k],lower=float(lo),upper=float(hi),atBoundary=abs(base[k]-lo)<1e-5 or abs(base[k]-hi)<1e-5) for k,lo,hi in zip(clinical+antkeys,clLo+[.001,1,6,0,0],clHi+[5,6,14,.8,2])]
(root/'data/covid/china-wave/fit-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
(root/'covid-china-fit.js').write_text('(typeof window===\'undefined\'?globalThis:window).CovidChinaFit='+json.dumps(report,ensure_ascii=False,separators=(',',':'))+';\n')
print(json.dumps({'parameters':base,'metrics':metrics,'peaks':peaks,'calls':calls},ensure_ascii=False,indent=2),flush=True)
proc.stdin.close();proc.terminate()
