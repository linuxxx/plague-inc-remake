"""Convert the supplied 2015 scenario's text records; never deserialize .NET code."""
import json, re, hashlib, sys
from pathlib import Path
import xml.etree.ElementTree as ET
ROOT=Path(__file__).resolve().parent.parent
records=json.loads((ROOT/'data/demon/original-records.json').read_text())
if len(sys.argv)>1:
    binary=Path(sys.argv[1]).read_bytes()
    assert hashlib.sha256(binary).hexdigest()=='586149a4a9e3e5abf957acb27a609a70cd1cfa6b4532a664762adc09e9ee1eca'
    assert all(r['text'].encode() in binary for r in records)
def scalar(v):
    if v in ('True','False'): return v=='True'
    if re.fullmatch(r'-?\d+(\.\d+)?',v): return float(v) if '.' in v else int(v)
    return v

def parse(text):
    result={}; section=None; item=None
    for line in text.splitlines():
        if not line.strip():continue
        depth=len(line)-len(line.lstrip());key,_,v=line.strip().partition(':')
        if depth==0:section=key;result[section]={};item=None
        elif depth==1:
            if section in ('global','Scenario Information'):result[section][key]=scalar(v)
            else:item=key;result[section][item]={}
        elif depth==2:result[section][item][key]=scalar(v)
    return result

def ast(e):return {'tag':e.tag,'attrs':e.attrib,'text':(e.text or '').strip(),'children':[ast(c) for c in e]}
disease=parse(records[0]['text']);gov=parse(records[1]['text'])['government_actions'];scenario=parse(records[2]['text'])['Scenario Information'];events=[ast(e) for e in ET.fromstring(records[3]['text']).find('GameEvents')]
data={'source':{'title':scenario['scen_title'],'author':'R34LM / Indiana Scones','version':scenario['scen_version'],'updated':scenario['scen_edited_date'],'workshop':'https://steamcommunity.com/sharedfiles/filedetails/?id=317178241','sha256':'586149a4a9e3e5abf957acb27a609a70cd1cfa6b4532a664762adc09e9ee1eca'},'global':disease['global'],'nodes':[{'id':k,**v} for k,v in disease['disease_tech'].items()],'government':[{'id':k,**v} for k,v in gov.items()],'scenario':scenario,'events':events}
(ROOT/'demon-data.js').write_text('/* Generated from the original A Demon Awakens v0.5 records. Credit: R34LM / Indiana Scones. */\n(function(root){root.DemonData='+json.dumps(data,ensure_ascii=False,separators=(',',':'))+";})(typeof window==='undefined'?globalThis:window);\n")
print({k:len(data[k]) for k in ['nodes','events','government']})
