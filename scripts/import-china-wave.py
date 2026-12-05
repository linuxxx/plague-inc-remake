"""Import public author-released observations, not the paper's inferred epidemic curve.
Usage: python3 scripts/import-china-wave.py /path/to/eeg-lanl/cov2-china2022
"""
import csv,json,hashlib,sys,pathlib,collections,shutil
source=pathlib.Path(sys.argv[1]);root=pathlib.Path(__file__).resolve().parents[1];dest=root/'data/covid/china-wave';dest.mkdir(exist_ok=True)
revision='7c3291f515b1c042e0dfb404789f916c9d198924'
base='https://github.com/eeg-lanl/cov2-china2022/blob/'+revision+'/'
records=[]
for name,metric in [('national_pcr','pcr'),('national_ant','antigen')]:
 shutil.copyfile(source/(name+'.csv'),dest/(name+'.csv'))
 for r in csv.DictReader((source/(name+'.csv')).open()):
  records.append(dict(date=r['Day'],metric=metric,value=float(r['positiverate'])/100,positive=float(r['Cases']),tests=float(r['Tests']),kind='digitized',source=base+name+'.csv',split=('train' if (metric=='pcr' and r['Day']<='2023-01-08') or (metric=='antigen' and r['Day']<='2023-01-08') else 'holdout')))
case=collections.defaultdict(float)
for r in csv.DictReader((source/'cases.csv').open()):
 if r['province'] not in ['aomen','taiwan','xianggang'] and '2022-11-01'<=r['ymd']<='2022-11-11':case[r['ymd']]+=float(r['locAsymNum'] or 0)+float(r['locIncrNum'] or 0)
records += [dict(date=d,metric='reported',value=v,kind='reported',split='train',source=base+'cases.csv') for d,v in sorted(case.items())]
survey=list(csv.DictReader((source/'survey.csv').open()));N=sum(int(r['PopulationSize2021']) for r in survey)
for col,metric in [('Symptomatic','surveySymptomatic'),('Recovered','surveyRecovered')]:
 records.append(dict(date='2022-12-26',metric=metric,value=sum(float(r[col])*int(r['PopulationSize2021']) for r in survey)/N,kind='online-survey',split='train',source=base+'survey.csv'))
shutil.copyfile(source/'survey.csv',dest/'survey.csv');shutil.copyfile(source/'LICENSE',dest/'LICENSE-LANL')
cdc='https://www.chinacdc.cn/jksj/xgbdyq/202411/t20241112_302573.html'
for date,metric,value,split in [('2023-01-05','hospital',1625000,'train'),('2023-01-05','severe',128000,'train'),('2023-01-04','hospitalDeaths',4273,'train'),('2023-01-23','hospital',248000,'train'),('2023-01-23','severe',36000,'train'),('2023-01-23','hospitalDeaths',896,'train'),('2023-01-30','hospital',144000,'holdout'),('2023-01-30','severe',14000,'holdout'),('2023-01-30','hospitalDeaths',434,'holdout')]:
 records.append(dict(date=date,metric=metric,value=value,kind='reported-anchor',split=split,source=('https://sccdc.cn/Article/View?id=26707' if date=='2023-01-23' else cdc)))
for metric,value in [('hospital',1270000),('severe',104018),('cumulativeHospitalDeaths',59938)]:
 records.append(dict(date='2023-01-12',metric=metric,value=value,kind='reported-anchor',split='train',source='https://www.sccdc.cn/Article/View?id=26641'))
# Additional primary-source tail anchors; their future values are not model inputs.
for date,hospital,severe,split,url in [
 ('2023-01-19',471739,51683,'train','https://www.chinacdc.cn/jksj/xgbdyq/202411/t20241112_302570.html'),
 ('2023-01-26',215958,26156,'train','https://www.chinacdc.cn/jksj/xgbdyq/202411/t20241112_302572.html')]:
 for metric,value in [('hospital',hospital),('severe',severe)]:records.append(dict(date=date,metric=metric,value=value,kind='reported-anchor',split='holdout' if metric=='severe' else split,source=url))
records.append(dict(date='2023-01-30',metric='antigen',value=.022,positive=2848,tests=132000,kind='reported-anchor',split='holdout',source=cdc))
# Freeze the previously published predictions for comparisons on identical dates.
previous=json.loads((dest/'previous-fit-v3.json').read_text())
for r in records:r['previousSplit']=next((old['split'] for old in previous['observations'] if old['date']==r['date'] and old['metric']==r['metric']),None)
data=dict(version=4,reviewed='2026-12-05',revision=revision,paper='https://doi.org/10.1038/s41467-023-39638-4',records=records,surveyPopulation=N,notes=['核酸/抗原曲线由论文作者从中疾控图中数字化，存在读图误差；不当作逐例登记。','在线调查有选择与自报偏倚；恢复指症状消失，不是实验室确认免疫。','住院和重症是当日在院存量，死亡是在院每日流量；均不等于全国所有感染或死亡。','本版抗原训练延长至 1 月 8 日，原 12 月 23 日至 1 月 8 日留出点改为训练并保留 previousSplit；1 月 9 日后抗原/PCR 及 1 月 30 日临床指标留出；新增 1 月 19/26 日真实在院人数用于拟合尾部，同期重症仅用于核对。数据已用于结构选择，属于回顾检验。'],sha256={n:hashlib.sha256((source/n).read_bytes()).hexdigest() for n in ['cases.csv','survey.csv','national_pcr.csv','national_ant.csv']})
(dest/'observations.json').write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
(root/'covid-china-data.js').write_text('(typeof window===\'undefined\'?globalThis:window).CovidChinaData='+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';\n')
print('Imported',len(records),'observations;',sum(r['split']=='holdout' for r in records),'held out')
