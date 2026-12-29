#!/usr/bin/env python3
"""Split legacy articles losslessly; validate dates, dedup and build indexes."""
import argparse
import collections
import datetime
import hashlib
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parents[1]
MARKETS = {'stock': 'articles.js', 'global': 'global-articles.js', 'crypto': 'crypto-articles.js'}

def read(path):
    return json.loads(path.read_text(encoding='utf-8'))

def write(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    payload = json.dumps(obj, ensure_ascii=False, indent=2, allow_nan=False) + '\n'
    if not path.exists() or path.read_text(encoding='utf-8') != payload:
        path.write_text(payload, encoding='utf-8')

def legacy(name):
    raw = (ROOT / name).read_text(encoding='utf-8')
    if not re.match(r'^\s*window\.ARTICLES\s*=', raw):
        raise ValueError(f'Invalid legacy wrapper: {name}')
    return json.loads(re.sub(r';\s*$', '', re.sub(r'^\s*window\.ARTICLES\s*=\s*', '', raw)))

def key(a):
    return a['date'] + '~' + (a.get('slot') or 'morning')

def digest(a):
    return hashlib.sha256(json.dumps(a, ensure_ascii=False, sort_keys=True, separators=(',', ':'), allow_nan=False).encode()).hexdigest()

def validate(a, date):
    if not re.fullmatch(r'\d{4}-\d{2}-\d{2}', date):
        raise ValueError(f'Invalid date: {date}')
    datetime.date.fromisoformat(date)
    if not isinstance(a, dict) or a.get('date') != date or not isinstance(a.get('title'), str) or not a['title'].strip():
        raise ValueError(f'Invalid article: {date}')
    if not re.fullmatch(r'[a-zA-Z0-9_-]+', a.get('slot') or 'morning'):
        raise ValueError(f'Invalid slot: {date}')
    for field in ('metrics', 'tags', 'sections', 'glossary', 'sources'):
        if field in a and a[field] is not None and not isinstance(a[field], list):
            raise ValueError(f'{key(a)}: {field} is not an array')

def group(articles):
    out = collections.defaultdict(list)
    seen = set()
    if not isinstance(articles, list):
        raise ValueError('Expected article array')
    for a in articles:
        validate(a, a['date'])
        k = key(a)
        if k in seen:
            raise ValueError(f'Duplicate: {k}')
        seen.add(k)
        out[a['date']].append(a)
    return out

def migration(folder, name):
    groups = group(legacy(name))
    for date, articles in groups.items():
        path = folder / (date + '.json')
        if path.exists() and read(path) != articles:
            raise ValueError(f'Refusing to overwrite {path}')
        write(path, articles)
        if read(path) != articles:
            raise ValueError(f'Migration mismatch: {path}')
    write(folder / 'legacy-state.json', {key(a): digest(a) for a in legacy(name)})
    print(f'{name}: {sum(map(len, groups.values()))} articles across {len(groups)} dates, exact values verified')

def sync_legacy(folder, name):
    statefile = folder / 'legacy-state.json'
    before = read(statefile)
    source = legacy(name)
    group(source)
    after = {key(a): digest(a) for a in source}
    for a in source:
        k = key(a)
        if before.get(k) == after[k]:
            continue
        p = folder / (a['date'] + '.json')
        existing = read(p) if p.exists() else []
        for i, old in enumerate(existing):
            if key(old) != k:
                continue
            if digest(old) not in (before.get(k), after[k]):
                raise ValueError(f'Conflicting JSON and legacy edits: {k}; manual merge required')
            existing[i] = a
            break
        else:
            existing.insert(0, a)
        write(p, existing)
    # Deletions in legacy do not delete archived JSON articles.
    write(statefile, after)

def stamp(v):
    if not isinstance(v, str) or not v:
        return 0
    try:
        t = datetime.datetime.fromisoformat(v.replace('Z', '+00:00'))
        if t.tzinfo is None:
            t = t.replace(tzinfo=datetime.timezone(datetime.timedelta(hours=9)))
        return int(t.timestamp() * 1000)
    except ValueError:
        return 0

def index(folder):
    days = []
    seen = set()
    for p in sorted(folder.glob('*.json'), reverse=True):
        if p.name in ('index.json', 'legacy-state.json'):
            continue
        articles = read(p)
        if not isinstance(articles, list) or not articles:
            raise ValueError(f'Empty or invalid archive: {p}')
        slots = []
        for a in articles:
            validate(a, p.stem)
            k = key(a)
            if k in seen:
                raise ValueError(f'Duplicate: {k}')
            seen.add(k)
            slots.append({k: a[k] for k in ('date', 'slot', 'slotLabel', 'title', 'publishedAt', 'updatedAt') if k in a})
            slots[-1]['contentHash'] = digest(a)
        days.append({'date': p.stem, 'path': p.name, 'count': len(articles), 'sha256': hashlib.sha256(p.read_bytes()).hexdigest(), 'entries': slots})
    if not days:
        raise ValueError(f'No articles: {folder}')
    write(folder / 'index.json', {'schemaVersion': 1, 'legacyBridge': True, 'days': days})
    print(f'{folder.name}: {len(seen)} articles, {len(days)} date files')

def main():
    parser = argparse.ArgumentParser()
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument('--migrate', action='store_true')
    modes.add_argument('--sync-legacy', action='store_true')
    args = parser.parse_args()
    for market, name in MARKETS.items():
        folder = ROOT / 'data' / market
        if args.migrate:
            migration(folder, name)
        if args.sync_legacy:
            sync_legacy(folder, name)
        index(folder)

if __name__ == '__main__':
    main()
