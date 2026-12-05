"""Clinical-evidence-constrained calibration through the actual game engine.
No hospital holdouts enter the loss. Antigen tail anchors train an explicitly
retrospective interpolation, with Jan 9–23 retained for residual checking.
Requires numpy/scipy in development; gameplay uses only the generated JS.
"""
import json,math,pathlib,subprocess,datetime
import numpy as np
from scipy.optimize import least_squares
from scipy.special import ndtr
root=pathlib.Path(__file__).resolve().parents[1]
def read(name):return json.loads((root/'data/covid/china-wave'/name).read_text())
data=read('observations.json');evidence=read('clinical-evidence.json');previous=read('previous-fit-v4.json')
proc=subprocess.Popen(['node',str(root/'scripts/china-wave-worker.mjs')],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
origin=datetime.date(2019,12,31)
def day(date):return (datetime.date.fromisoformat(date)-origin).days
calls=0
frozen=['beta1','beta2','beta3','seed','asym','pcrDuration','pcrScale','severeScale','criticalStay','preCritical','deathCapture','hospitalDelay']
base={k:previous['parameters'][k] for k in frozen}
def run(p):
 global calls
 calls+=1;proc.stdin.write(json.dumps({'parameters':p})+'\n');proc.stdin.flush();r=json.loads(proc.stdout.readline())
 if 'error' in r:raise RuntimeError(r['error'])
 if not r['valid']:raise ValueError('Invalid game state')
 return r
clinical=['hospitalScale','wardMedian','wardSigma','dischargeSpeed','hospitalLongShare','dischargeTransition']
clLo=[.001,8,.3,1,0,3];clHi=[1,25,1.1,8,.5,14]
clinrows=[r for r in data['records'] if r['metric']=='hospital' and r['split']=='train']
def durationCDF(p,series):
 ages=np.arange(1,161);surv=np.maximum(1e-12,1-ndtr(np.log(ages/p['wardMedian'])/p['wardSigma']));surv=np.r_[1,surv]
 ratio=surv[1:]/surv[:-1];pooled=np.zeros(160);total=0
 # Match the study's admission window; include subsequent recovery rather than
 # falsely treating patients still in hospital at game end as discharged.
 start,end=map(day,evidence['hospital']['admissionWindow'])
 for r in series:
  if not start<=r['day']<=end:continue
  w=r['wardAdmissions'];rates=1+(p['dischargeSpeed']-1)*np.clip((r['day']+ages-day('2023-01-06'))/p['dischargeTransition'],0,1)
  survival=(1-p['hospitalLongShare'])*np.cumprod(ratio**rates)+p['hospitalLongShare']*surv[1:]
  pooled+=w*(1-survival);total+=w
 return ages,pooled/total

def clinicalLoss(x,tolerance=None):
 p={**base,**dict(zip(clinical,x))};result=run(p);series=result['series'];byDay={r['day']:r for r in series}
 loss=[math.log((byDay[day(r['date'])]['hospital']+1)/(r['value']+1))/.12 for r in clinrows]
 ages,cdf=durationCDF(p,series)
 for q in evidence['hospital']['quantiles']:loss.append((np.interp(q['days'],ages,cdf)-q['probability'])/(tolerance or evidence['hospital']['cdfTolerance']))
 return loss
starts=[[.15,16,.6,2,.1,7],[.12,19,.77,7,.12,13],[.15,12,.5,3,.2,10]]
fits=[least_squares(clinicalLoss,start,bounds=(clLo,clHi),max_nfev=220) for start in starts]
clin=min(fits,key=lambda f:sum(f.fun**2));base.update({k:float(v) for k,v in zip(clinical,clin.x)})
print('Clinical training objectives',[float(sum(f.fun**2)) for f in fits],flush=True)
antkeys=['antigenScale','antigenSampling','antigenReportDays','antigenReportShare','antigenDuration']
antLo=[.001,0,3,0,.5];antHi=[5,2,28,1,6]
antrows=[r for r in data['records'] if r['metric']=='antigen' and r['split']=='train']
def antLoss(x):
 byDay={r['day']:r for r in run({**base,**dict(zip(antkeys,x))})['series']}
 # Objective weights, not confidence intervals: official rounded anchors get
 # stronger weight than the digitized daily series. Disclose sensitivity below.
 return [(byDay[day(r['date'])]['antigen']-r['value'])/(.005 if r['kind']=='reported-anchor' else .02) for r in antrows]
candidates=[]
for shape in [2,3,4,5]:
 base['antigenReportShape']=shape
 fit=least_squares(antLoss,[.9,.15,18,.25,1],bounds=(antLo,antHi),max_nfev=180)
 candidates.append((float(sum(fit.fun**2)),shape,fit))
_,shape,ant=min(candidates,key=lambda x:x[0]);base['antigenReportShape']=shape;base.update({k:float(v) for k,v in zip(antkeys,ant.x)})
result=run(base);series={x['day']:x for x in result['series']}
metrics=[]
for metric in sorted({r['metric'] for r in data['records']}):
 for split in ['train','holdout']:
  rows=[r for r in data['records'] if r['metric']==metric and r['split']==split]
  if not rows:continue
  rmse=math.sqrt(sum((series[day(r['date'])][metric]-r['value'])**2 for r in rows)/len(rows));scale=sum(r['value'] for r in rows)/len(rows)
  metrics.append(dict(metric=metric,split=split,n=len(rows),rmse=rmse,relativeRMSE=rmse/scale if scale else None))
peaks=[]
for metric,date in [('pcr','2022-12-25'),('hospital','2023-01-05'),('severe','2023-01-05'),('hospitalDeaths','2023-01-04')]:
 peak=max(result['series'],key=lambda r:r[metric]);peaks.append(dict(metric=metric,referenceDate=date,modelDate=str(origin+datetime.timedelta(days=peak['day'])),errorDays=peak['day']-day(date),value=peak[metric]))
oldSeries={x['day']:x for x in previous['baseline']+read('previous-v4-extension.json')['baseline']}
comparisons=[]
for metric in ['antigen','hospital','pcr','severe','hospitalDeaths']:
 rows=[r for r in data['records'] if r['metric']==metric and r['split']=='holdout'];scale=sum(r['value'] for r in rows)/len(rows)
 before=math.sqrt(sum((oldSeries[day(r['date'])][metric]-r['value'])**2 for r in rows)/len(rows));after=next(m['rmse'] for m in metrics if m['metric']==metric and m['split']=='holdout')
 comparisons.append(dict(metric=metric,n=len(rows),dates=sorted(r['date'] for r in rows),previousRMSE=before,currentRMSE=after,previousRelativeRMSE=before/scale,currentRelativeRMSE=after/scale))
ages,cdf=durationCDF(base,result['series']);duration=dict(quantiles=[dict(probability=q['probability'],reference=q['days'],model=float(np.interp(q['probability'],cdf,ages))) for q in evidence['hospital']['quantiles']],meanApprox=float(1+sum(1-cdf)),remainingAfter160=float(1-cdf[-1]),mapping=evidence['hospital']['mapping'])
sensitivity=[]
for tolerance in [.03,.10]:
 fit=least_squares(lambda x:clinicalLoss(x,tolerance),clin.x,bounds=(clLo,clHi),max_nfev=180)
 p={**base,**dict(zip(clinical,fit.x))};r=run(p);a,c=durationCDF(p,r['series']);d={x['day']:x for x in r['series']}
 sensitivity.append(dict(cdfTolerance=tolerance,quantiles=[float(np.interp(q,c,a)) for q in [.25,.5,.75]],hospitalJan30=d[day('2023-01-30')]['hospital'],hospitalFeb6=d[day('2023-02-06')]['hospital']))
limitations=previous['limitations'][:5]+[
 '住院研究包含重症、死亡与35名未出院者；将其8/11/16天分位数迁移到普通恢复支路是软约束，不能宣称还原了全国患者级住院分布。',
 '对数正态形状、出院响应分组及日历过渡仍为假设；取消60天长程均值自由参数。周转倍率与过渡时长达到搜索上界，未识别为政策独立疗效。',
 '分位数CDF容差0.06和观测残差权重是模型正则化选择，不是标准误或置信区间；报告另列0.03/0.10敏感性结果。',
 '28人抗原配对研究仅两次检测，检测日期为均值；平滑检测核不能解释为精确个体清除分布。早期Omicron向BA.5.2/BF.7迁移不确定。',
 '抗原复测/延迟上报核是观测假设，不是病毒持续阳性或传染期。首检参与衰减与重复上报权重仍需个体上传数据识别。',
 '抗原1月30日旧留出点改作训练，并加入2月6日尾部锚点。1月9—23日检验是回顾插值；不能冒充向未来预测。此前v3到v4复用的17点仍保留追溯字段。',
 '住院1月30日和2月6日不进入损失，但结构探索已看过残差；所有对照均非完全独立外部验证。',
 '新增2月6日仍有明显住院、重症与死亡偏差；不能仅引用1月30日改善而宣称长尾全部校准。',
 '抗原条件于历史自愿上传检测量；数字化分母与阳性率误差相关。采样修正系数可能到0边界，表示本次训练未识别该额外作用，不等于无样本偏倚。',
 '结算延长至2月6日；1月26日之后疫苗供给沿用最后记录，其他地区仍为背景情景。']
report=dict(version=5,generated='2026-12-05',parameters=base,method='真实住院队列的8/11/16天分位数软约束实际入院队列的恢复时长；按已住院天数推进出院与床位占用，取消60天长程均值。抗原分开小样本检测核、首检选择和复测/上报延迟；两个尾部端点用于校准，1月9—23日仅作回顾插值核对。传播、重症与死亡参数保持v4。',engineCalls=calls,metrics=metrics,peaks=peaks,observations=[{**r,'model':series[day(r['date'])][r['metric']],'residual':series[day(r['date'])][r['metric']]-r['value']} for r in data['records']],baseline=result['series'],final=result['final'],limitations=limitations,clinicalEvidence=evidence,duration=duration,sensitivity=sensitivity)
report['comparison']=dict(previousVersion=4,previousCommit='f36d585',note='同日期比较v4。抗原1月30日改作训练，2月6日加入训练；检验仅为1月9—23日回顾插值。住院两个尾部日期均未拟合。旧版2月6日值为原内核延长结算后的外推，非旧版已发布预测。',metrics=comparisons)
report['endpointComparison']=[dict(date=r['date'],metric=r['metric'],observed=r['value'],previous=oldSeries[day(r['date'])][r['metric']],current=series[day(r['date'])][r['metric']],split=r['split']) for r in data['records'] if r['date'] in ['2023-01-30','2023-02-06'] and r['metric'] in ['hospital','antigen']]
report['fitProtocol']=dict(frozen=frozen,clinicalTrainingDates=[r['date'] for r in clinrows],antigenTrainingDates=[r['date'] for r in antrows],clinicalTrainingObjectives=[float(sum(f.fun**2)) for f in fits],antigenShapeTrainingObjectives=[dict(shape=k,loss=v) for v,k,f in candidates],antigenObjectiveScale=dict(digitized=.02,reportedAnchor=.005),dischargeAnchorDate='2023-01-06',dischargeTransitionDays=base['dischargeTransition'])
report['bounds']=[dict(parameter=k,value=base[k],lower=float(lo),upper=float(hi),atBoundary=abs(base[k]-lo)<1e-5 or abs(base[k]-hi)<1e-5) for k,lo,hi in zip(clinical+antkeys,clLo+antLo,clHi+antHi)]
(root/'data/covid/china-wave/fit-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
(root/'covid-china-fit.js').write_text("(typeof window==='undefined'?globalThis:window).CovidChinaFit="+json.dumps(report,ensure_ascii=False,separators=(',',':'))+';\n')
print(json.dumps(dict(parameters=base,comparison=report['comparison'],duration=duration,endpoints=report['endpointComparison'],sensitivity=sensitivity),ensure_ascii=False,indent=2),flush=True)
proc.stdin.close();proc.terminate()
