"""Refit transmission after explicit isolation; clinical duration kernels stay fixed.
Training rows only. Historical holdouts are retrospective checks, not external validation.
"""
import json,math,pathlib,subprocess,datetime
from scipy.optimize import least_squares
root=pathlib.Path(__file__).resolve().parents[1]
data=json.loads((root/'data/covid/china-wave/observations.json').read_text())
old=json.loads((root/'data/covid/china-wave/fit-report.json').read_text())
base=old['parameters'];epoch=datetime.date(2019,12,31)
def day(s):return (datetime.date.fromisoformat(s)-epoch).days
worker=subprocess.Popen(['node',str(root/'scripts/china-wave-worker.mjs')],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
keys=['beta1','beta2','beta3','seed','hospitalScale','antigenScale'];calls=0
rows=[r for r in data['records'] if r['split']=='train']
def run(p):
 global calls
 calls+=1;worker.stdin.write(json.dumps({'parameters':p})+'\n');worker.stdin.flush();r=json.loads(worker.stdout.readline())
 if r.get('error') or not r['valid']:raise RuntimeError(r.get('error','invalid state'))
 return r
def loss(x):
 p={**base,**dict(zip(keys,x))};r=run(p);by={v['day']:v for v in r['series']};out=[]
 for row in rows:
  m=row['metric'];pred=by[day(row['date'])][m];obs=row['value']
  if m in ['pcr','antigen']:out.append((pred-obs)/(.015 if m=='pcr' else .02))
  elif m in ['hospital','reported']:out.append(math.log((pred+1)/(obs+1))/.2)
  elif m in ['surveySymptomatic','surveyRecovered']:out.append((pred-obs)/.08)
 return out
fit=least_squares(loss,[base[k] for k in keys],bounds=([.03,.03,.1,100,.001,.001],[1,1,1.5,50000,1,5]),max_nfev=90,x_scale='jac')
p={**base,**dict(zip(keys,map(float,fit.x)))};r=run(p);by={v['day']:v for v in r['series']};metrics=[]
for m in sorted({x['metric'] for x in data['records']}):
 for split in ['train','holdout']:
  rr=[x for x in data['records'] if x['metric']==m and x['split']==split]
  if not rr:continue
  err=math.sqrt(sum((by[day(x['date'])][m]-x['value'])**2 for x in rr)/len(rr));mean=sum(x['value'] for x in rr)/len(rr)
  metrics.append(dict(metric=m,split=split,n=len(rr),rmse=err,relativeRMSE=err/mean if mean else None))
peaks=[]
for m,d in [('pcr','2022-12-25'),('hospital','2023-01-05'),('severe','2023-01-05')]:
 peak=max(r['series'],key=lambda x:x[m]);peaks.append(dict(metric=m,referenceDate=d,modelDate=str(epoch+datetime.timedelta(days=peak['day'])),errorDays=peak['day']-day(d)))
report=dict(version=6,generated='2026-12-05',parameters=p,baseline=r['series'],metrics=metrics,peaks=peaks,calls=calls,fitParameters=keys,method='隔离批次替代汇总隔离折扣后，用原训练点重新估计三个时期传播系数、初始暴露、住院与抗原尺度。转阴分布、复查日期、临床住院时长核、疫苗和重症死亡风险不参与本次优化。残差权重为建模选择而非置信区间。',limitations=['转阴六批次近似参考上海BA.2的8/12/15天四分位，跨变异株迁移、Ct插值与每例追踪3名易感接触者仍是假设。','未独立估计国家政策执行率、转运容量或个人临床指标；转院量由既有风险与病程生成。','旧住院队列核保持不变，核酸等待增加实际占床；v5时长敏感性不能直接当作本版完整住院分布。','数据拆分沿用此前回顾训练/留出，已看过留出残差，不能称为全新外部验证。','2023-02-06之后属于游戏推演，沿用末期参数，不代表2023年后真实防控或流行株。'],trainingRows=[{'date':x['date'],'metric':x['metric']} for x in rows if x['metric'] in ['pcr','antigen','hospital','reported','surveySymptomatic','surveyRecovered']])
(root/'data/covid/china-wave/policy-fit-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
(root/'covid-policy-fit.js').write_text("(typeof window==='undefined'?globalThis:window).CovidPolicyFit="+json.dumps(report,ensure_ascii=False,separators=(',',':'))+';\n')
print(json.dumps({'calls':calls,'parameters':{k:p[k] for k in keys},'metrics':metrics,'peaks':peaks},ensure_ascii=False,indent=2),flush=True)
worker.stdin.close();worker.terminate()
