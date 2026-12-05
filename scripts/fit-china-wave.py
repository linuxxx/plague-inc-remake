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
base={}
def run(p):
 global calls
 calls+=1;proc.stdin.write(json.dumps({'parameters':p})+'\n');proc.stdin.flush();r=json.loads(proc.stdout.readline())
 if 'error' in r:raise RuntimeError(r['error'])
 if not r['valid']:raise ValueError('Invalid simulated state')
 return r
trans=['beta1','beta2','beta3','seed','asym','pcrDuration','pcrScale']
trans0=[.2,.25,.8,300,.12,9,.8]
# Broad bounds constrain the optimiser, not empirical confidence intervals.
transLo=[.02,.02,.05,1,.02,2,.05];transHi=[.8,1.4,2,1e5,.5,35,5]
rows=[r for r in data['records'] if r['split']=='train' and r['metric'] in ['reported','pcr','surveySymptomatic','surveyRecovered']]
def transLoss(t):
 p=dict(zip(trans,t));r=run(p);series={x['day']:x for x in r['series']};loss=[]
 for row in rows:
  actual=series[day(row['date'])][row['metric']];v=row['value']
  loss.append(math.log((actual+1)/(v+1))/.18 if row['metric']=='reported' else (actual-v)/(.025 if row['metric']=='pcr' else .035))
 loss.append(max(0,p['beta1']-p['beta2'])/.02)
 return loss
fit=least_squares(transLoss,trans0,bounds=(transLo,transHi),x_scale='jac',max_nfev=180,ftol=1e-9)
base=dict(zip(trans,fit.x));print('Transmission',json.dumps(base), 'loss',float(np.mean(np.square(fit.fun))),flush=True)
# Fit antigen selection scale ONLY to the rising phase through Dec 22; later antigen is held out.
antrows=[r for r in data['records'] if r['metric']=='antigen' and r['split']=='train']
def antLoss(t):
 series={x['day']:x for x in run({**base,'antigenScale':float(t[0]),'antigenDuration':float(t[1])})['series']}
 return [(series[day(r['date'])]['antigen']-r['value'])/.01 for r in antrows]
ant=least_squares(antLoss,[.7,6],bounds=([.05,2],[5,base['pcrDuration']]),max_nfev=60);base.update(antigenScale=float(ant.x[0]),antigenDuration=float(ant.x[1]))
clinical=['hospitalScale','severeScale','hospitalStay','criticalStay','preCritical','deathCapture','hospitalDelay']
cl0=[1,1,7,8,3,.3,3];clLo=[.001,.4,3.1,1.1,1.1,.01,2.1];clHi=[5,8,30,25,12,1,12]
clinrows=[r for r in data['records'] if r['split']=='train' and r['metric'] in ['hospital','severe','hospitalDeaths','cumulativeHospitalDeaths']]
def clinicalLoss(t):
 p={**base,**dict(zip(clinical,t))};result=run(p);series={x['day']:x for x in result['series']};loss=[]
 for row in clinrows:
  actual=series[day(row['date'])][row['metric']];loss.append(math.log((actual+1)/(row['value']+1))/.12)
 # Smooth peak centroid around published peak dates, instead of a discontinuous argmax.
 for metric,date in [('hospital','2023-01-05'),('severe','2023-01-05'),('hospitalDeaths','2023-01-04')]:
  vals=np.array([x[metric] for x in result['series']]);weights=(vals/max(vals))**12
  center=sum(x['day']*w for x,w in zip(result['series'],weights))/sum(weights)
  loss.append((center-day(date))/2)
 return loss
clin=least_squares(clinicalLoss,cl0,bounds=(clLo,clHi),x_scale='jac',max_nfev=160,ftol=1e-9)
base.update(dict(zip(clinical,clin.x)));base={k:float(v) for k,v in base.items()}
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
report=dict(version=3,generated='2026-12-05',parameters=base,method='分阶段有界最小二乘；使用实际游戏内核。病例对数误差、阳性率及调查比例误差拟合传播；临床存量、峰值时点及在院死亡拟合住院病程与观测覆盖系数。留出数据从未参与目标函数。',engineCalls=calls,metrics=metrics,peaks=peaks,observations=rows,baseline=result['series'],final=result['final'],limitations=['在线自报调查和图表数字化有偏差；未估计参数的统计置信区间。','2022 年末全国实际 IFR 无法仅由在院死亡识别；死亡观测覆盖系数与真实 IFR 相互混淆，不能将其解释为实测漏报率。','60–79 / 80+ 未接种 IFR 使用上海 BA.2 的 0.31% / 2.22%，向 BA.5.2 / BF.7 迁移仍不确定；<60 岁 0.002% 为情景代理。','重症年龄形状使用上海 ISR/IFR 比代理，整体比例、住院停留和重症停留按全国临床指标再拟合；不是每个参数都可独立识别。','11 月初接种年龄分布以 11 月 28 日快照按同期全国剂次人数缩放；接种日期、个体感染史与院外死亡分布未逐人建模。','留出数据未进入目标函数，但已用于检查残差和改进住院停留分布；属于回顾检验，不宣称完全独立外部验证。','本次只拟合中国 2022 年末全国波次；其他地区及 2019 起始篇章仍为背景情景。'])
(root/'data/covid/china-wave/fit-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
(root/'covid-china-fit.js').write_text('(typeof window===\'undefined\'?globalThis:window).CovidChinaFit='+json.dumps(report,ensure_ascii=False,separators=(',',':'))+';\n')
print(json.dumps({'parameters':base,'metrics':metrics,'peaks':peaks,'calls':calls},ensure_ascii=False,indent=2),flush=True)
proc.stdin.close();proc.terminate()
