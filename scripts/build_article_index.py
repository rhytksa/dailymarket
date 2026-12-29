#!/usr/bin/env python3
"""Lossless legacy migration and deterministic per-market index generation."""
import json, pathlib, re, hashlib, argparse
ROOT = pathlib.Path(__file__).resolve().parents[1]
MARKETS = {'stock':'articles.js','global':'global-articles.js','crypto':'crypto-articles.js'}
def write(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
def legacy(name):
    raw=(ROOT/name).read_text(encoding='utf-8')
    return json.loads(re.sub(r';\s*$', '', re.sub(r'^\s*window\.ARTICLES\s*=\s*','',raw)))
def validate(a, date):
    if not isinstance(a,dict) or a.get('date')!=date or not isinstance(a.get('title'),str):
        raise ValueError(f'Invalid article: {date}')
def migrate(market, name):
    source=legacy(name)
    groups={}
    for a in source:
        date=a['date']
        if not re.fullmatch(r'\d{4}-\d{2}-\d{2}',date): raise ValueError(date)
        validate(a,date)
        groups.setdefault(date,[]).append(a)
    for date, articles in groups.items():
        p=ROOT/'data'/market/(date+'.json')
        if p.exists() and json.loads(p.read_text(encoding='utf-8'))!=articles:
            raise ValueError(f'Refusing overwrite: {p}')
        write(p,articles)
    for date, articles in groups.items():
        assert json.loads((ROOT/'data'/market/(date+'.json')).read_text(encoding='utf-8'))==articles
    print(market, len(source), 'articles verified across',len(groups),'dates')
def index(market):
    folder=ROOT/'data'/market
    days=[]
    for p in sorted(folder.glob('????-??-??.json'),reverse=True):
        articles=json.loads(p.read_text(encoding='utf-8'))
        if not isinstance(articles,list) or not articles: raise ValueError(str(p))
        for a in articles: validate(a,p.stem)
        days.append({'date':p.stem,'path':p.name,'count':len(articles),'sha256':hashlib.sha256(p.read_bytes()).hexdigest()})
    if not days: raise ValueError(f'No articles for {market}')
    write(folder/'index.json',days)
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--migrate',action='store_true')
    args=parser.parse_args()
    for market,name in MARKETS.items():
        if args.migrate: migrate(market,name)
        index(market)
