#!/usr/bin/env python3
"""Slot tab logic test for index.html / crypto.html.

Runs each page's inline script in QuickJS with a minimal DOM stub and checks
which tab labels the slot bar renders for a given set of articles.
"""
import json
import re
import sys

import quickjs

PREFIX = r"""
var __els = {};
function __mk(sel){ return {sel:sel, innerHTML:'', dataset:{}, hidden:false, onclick:null,
  setAttribute:function(){}, remove:function(){},
  querySelector:function(){return null}, querySelectorAll:function(){return []}}; }
var document = {
  documentElement:{dataset:{}},
  querySelector:function(sel){ if(!__els[sel]) __els[sel]=__mk(sel); return __els[sel]; },
  querySelectorAll:function(){ return []; },
  addEventListener:function(){}
};
var localStorage={getItem:function(){return null},setItem:function(){}};
var location={hash:''};
function matchMedia(){ return {matches:false}; }
var __radarDates = RADAR_DATES;
var window={ ARTICLES:ARTICLES_FIXTURE, addEventListener:function(){}, scrollTo:function(){} };
var ARTICLES = window.ARTICLES;
window.RADAR = HAS_RADAR ? {
  dates:function(){ return {then:function(fn){ fn(__radarDates); return {catch:function(){}}; }}; },
  strip:function(){}, slot:function(){}
} : undefined;
var RADAR = window.RADAR;
var READ_SEL = READ_SEL_FIXTURE;
"""

SUFFIX = r"""
(function(){
  var init = __els[READ_SEL] ? __els[READ_SEL].innerHTML : null;
  var h1 = __hash('HASH1'), m1 = __els['#main'] ? __els['#main'].innerHTML : null;
  var h2 = __hash('HASH2'), m2 = __els['#main'] ? __els['#main'].innerHTML : null;
  return JSON.stringify({initial:init, hash1:h1, hash2:h2, main1:m1, main2:m2});
})()
"""

HASHFN = r"""
function __hash(h){
  location.hash = h ? '#' + h : '';
  if(__els[READ_SEL]) __els[READ_SEL].innerHTML='';
  render();
  return __els[READ_SEL] ? __els[READ_SEL].innerHTML : null;
}
"""


def inline_script(path):
    html = open(path, encoding='utf-8').read()
    body = html.rsplit('<script>', 1)[1]
    return body.split('</script>')[0]


def labels(html):
    if not html:
        return []
    return re.findall(r'class="slot"[^>]*>([^<]*)</button>', html)


def run(path, fixture, radar_dates, has_radar, h1, h2):
    script = inline_script(path)
    prog = (
        PREFIX.replace('ARTICLES_FIXTURE', json.dumps(fixture, ensure_ascii=False))
        .replace('RADAR_DATES', json.dumps(radar_dates))
        .replace('HAS_RADAR', 'true' if has_radar else 'false')
        .replace('READ_SEL_FIXTURE', "'#slots'" if path.endswith('index.html') else "'#main'")
        + script
        + HASHFN
        + SUFFIX.replace('HASH1', h1).replace('HASH2', h2)
    )
    ctx = quickjs.Context()
    out = ctx.eval(prog)
    return json.loads(out)


def art(date, slot=None, label=None, published_at=None, updated_at=None):
    a = {
        "date": date,
        "title": "t",
        "subtitle": "s",
        "tags": ["x"],
        "asof": "a",
        "metrics": [["코스피", "1", 0.1]],
        "summary": "sum",
        "sections": [{"title": "s1", "paragraphs": ["p"], "refs": [1]}],
        "glossary": [{"term": "t", "definition": "d"}],
        "sources": [{"name": "n", "url": "https://example.com"}],
    }
    if slot is not None:
        a["slot"] = slot
    if label is not None:
        a["slotLabel"] = label
    if published_at is not None:
        a["publishedAt"] = published_at
    if updated_at is not None:
        a["updatedAt"] = updated_at
    return a


CASES = []

# 1. only the default (morning) edition, radar has a summary for the date
CASES.append({
    "name": "아침 하나 + 레이더 요약",
    "file": "index.html",
    "fixture": [art("2026-12-02")],
    "radar": ["2026-12-02"],
    "has_radar": True,
    "h1": "2026-12-02~summary",
    "h2": "2026-12-02",
})

# 2. 아침 + 점심(u1 alias) + 요약; radar has the date too
CASES.append({
    "name": "아침 + 점심(u1) + 요약",
    "file": "index.html",
    "fixture": [art("2026-12-02"), art("2026-12-02", "u1")],
    "radar": ["2026-12-02"],
    "has_radar": True,
    "h1": "2026-12-02~lunch",
    "h2": "2026-12-02~u1",
})

# 3. only morning, radar has no summary for the date -> no tab bar at all
CASES.append({
    "name": "아침 하나, 레이더 없음",
    "file": "index.html",
    "fixture": [art("2026-12-02")],
    "radar": ["2026-11-30"],
    "has_radar": True,
    "h1": "2026-12-02",
    "h2": "2026-12-02",
})

# 4. slotLabel override + unknown extra slot, no radar
CASES.append({
    "name": "slotLabel 재정의 + 사용자 슬롯",
    "file": "index.html",
    "fixture": [art("2026-12-02"), art("2026-12-02", "afternoon", "장중 점검"),
                art("2026-12-02", "special", "특집")],
    "radar": [],
    "has_radar": False,
    "h1": "2026-12-02",
    "h2": "2026-12-02~afternoon",
})

# 5. crypto: morning + lunch + extra, no summary tab concept
CASES.append({
    "name": "코인: 아침 + 점심 + 추가",
    "file": "crypto.html",
    "fixture": [art("2026-12-02"), art("2026-12-02", "lunch"), art("2026-12-02", "extra")],
    "radar": [],
    "has_radar": False,
    "h1": "2026-12-02~extra",
    "h2": "2026-12-02~u3",
})

# 6. crypto: single edition -> no tab bar
CASES.append({
    "name": "코인: 아침 하나",
    "file": "crypto.html",
    "fixture": [art("2026-12-02")],
    "radar": [],
    "has_radar": False,
    "h1": "2026-12-02",
    "h2": "",
})

# 7. direct link to an unpublished edition -> friendly message, no crash
CASES.append({
    "name": "없는 발행본 직접 주소",
    "file": "index.html",
    "fixture": [art("2026-12-02")],
    "radar": ["2026-12-02"],
    "has_radar": True,
    "h1": "2026-12-02~afternoon",
    "h2": "2026-12-02~summary",
})

# 8-11. publishedAt rendering (upload timestamp)
CASES.append({
    "name": "업로드 시각: 오프셋 + 수정 시각",
    "file": "index.html",
    "fixture": [art("2026-12-02", published_at="2026-12-02T22:50:14+09:00",
                    updated_at="2026-12-02T23:05:02+09:00")],
    "radar": ["2026-12-02"],
    "has_radar": True,
    "h1": "2026-12-02",
    "h2": "2026-12-02",
})

CASES.append({
    "name": "업로드 시각: UTC(Z) 표기를 KST로 변환",
    "file": "index.html",
    "fixture": [art("2026-12-02", published_at="2026-12-02T14:14:30Z")],
    "radar": [],
    "has_radar": False,
    "h1": "2026-12-02",
    "h2": "2026-12-02",
})

CASES.append({
    "name": "업로드 시각: 공백 구분 표기",
    "file": "index.html",
    "fixture": [art("2026-12-02", published_at="2026-12-02 08:05:07")],
    "radar": [],
    "has_radar": False,
    "h1": "2026-12-02",
    "h2": "2026-12-02",
})

CASES.append({
    "name": "업로드 시각: 값이 없으면 표시 안 함",
    "file": "index.html",
    "fixture": [art("2026-12-02")],
    "radar": [],
    "has_radar": False,
    "h1": "2026-12-02",
    "h2": "2026-12-02",
})

CASES.append({
    "name": "업로드 시각: 코인 기사",
    "file": "crypto.html",
    "fixture": [art("2026-12-02", published_at="2026-12-02T23:14:30+09:00")],
    "radar": [],
    "has_radar": False,
    "h1": "2026-12-02",
    "h2": "2026-12-02",
})

ok = True
for c in CASES:
    try:
        r = run(c["file"], c["fixture"], c["radar"], c["has_radar"], c["h1"], c["h2"])
    except Exception as e:  # noqa: BLE001
        print("FAIL", c["name"], "error:", e)
        ok = False
        continue
    print(c["name"])
    print("   최초:", labels(r["initial"]))
    print("  hash1:", labels(r["hash1"]), "| raw:", (r["hash1"] or "")[:60])
    print("  hash2:", labels(r["hash2"]))
    c["result"] = r

# assertions
def expect(case, key, want):
    global ok
    got = labels(case["result"][key])
    if got != want:
        print("  !! FAIL", case["name"], key, "expected", want, "got", got)
        ok = False

expect(CASES[0], "initial", ["아침", "요약"])
expect(CASES[1], "initial", ["아침", "점심", "요약"])
expect(CASES[1], "hash1", ["아침", "점심", "요약"])
expect(CASES[1], "hash2", ["아침", "점심", "요약"])
expect(CASES[2], "initial", [])
expect(CASES[3], "initial", ["아침", "장중 점검", "특집"])
expect(CASES[3], "hash2", ["아침", "장중 점검", "특집"])
expect(CASES[4], "initial", ["아침", "점심", "추가"])
expect(CASES[4], "hash1", ["아침", "점심", "추가"])
expect(CASES[5], "initial", [])
expect(CASES[6], "hash1", ["아침", "요약"])
if '발행본이 아직 없습니다' not in (CASES[6]["result"]["main1"] or ""):
    print("  !! FAIL unpublished-edition message missing"); ok = False
if 'radar-slot' not in (CASES[6]["result"]["main2"] or ""):
    print("  !! FAIL summary slot did not render radar area"); ok = False

def eyebrow(case):
    h = case["result"]["main2"] or ""
    m = re.search(r'MA[R]KET · [^·]+· ([^<]+)</div>', h)
    return m.group(1) if m else None

# eyebrow must use the readable label, including for the u1 alias
for c in CASES[:1] + CASES[1:2]:
    print("  eyebrow:", eyebrow(c))

def check_pub(case, key, stamp, updated=None, top=True):
    global ok
    h = case["result"][key] or ""
    if 'class="pubtime"' not in h:
        print("  !! FAIL", case["name"], key, "pubtime block missing")
        ok = False
        return
    if stamp not in h:
        print("  !! FAIL", case["name"], key, "expected stamp", stamp)
        ok = False
    if updated is not None:
        if updated not in h:
            print("  !! FAIL", case["name"], key, "expected update note", updated)
            ok = False
    elif 'pubtime-u' in h:
        print("  !! FAIL", case["name"], key, "unexpected update note")
        ok = False
    if top:
        if not (h.index('class="pubtime"') < h.index('class="eyebrow"')):
            print("  !! FAIL", case["name"], key, "timestamp is not above the eyebrow")
            ok = False


check_pub(CASES[7], "main2", "2026년 12월 2일 22:50:14 KST", "수정 12월 2일 23:05:02")
check_pub(CASES[8], "main2", "2026년 12월 2일 23:14:30 KST")
check_pub(CASES[9], "main2", "2026년 12월 2일 08:05:07 KST")
check_pub(CASES[11], "main2", "2026년 12월 2일 23:14:30 KST")
if 'class="pubtime"' in (CASES[10]["result"]["main2"] or ""):
    print("  !! FAIL", CASES[10]["name"], "pubtime rendered without publishedAt")
    ok = False
if 'datetime="2026-12-02T22:50:14+09:00"' not in (CASES[7]["result"]["main2"] or ""):
    print("  !! FAIL machine-readable datetime missing")
    ok = False

# --- radar.js: the 장 요약 (summary) slot must show the aggregation timestamp ---
RADAR_PREFIX = r"""
var document={querySelector:function(){return null},querySelectorAll:function(){return []},
  createElement:function(){return {}} };
var window={};
var location={hash:''};
var BRIEF = BRIEF_FIXTURE;
function fetch(){ return Promise.resolve({ok:true,json:function(){return Promise.resolve(BRIEF)}}); }
"""

RADAR_SUFFIX = r"""
var __el={innerHTML:'',querySelector:function(){return null},querySelectorAll:function(){return []}};
window.RADAR.slot(__el, '2026-12-02');
"""


def run_radar(brief):
    src = open('radar.js', encoding='utf-8').read()
    prog = RADAR_PREFIX.replace('BRIEF_FIXTURE', json.dumps(brief, ensure_ascii=False)) + src + RADAR_SUFFIX
    ctx = quickjs.Context()
    ctx.eval(prog)
    for _ in range(50):
        if not ctx.execute_pending_job():
            break
    return ctx.eval('__el.innerHTML')


def brief_fixture(**stamps):
    b = {
        "asOf": "2026-12-02",
        "title": "한·미 주요 시장 지표 자동 집계",
        "summary": "요약",
        "metrics": [{"key": "kospi", "value": 5348.86, "previous": 5284.4, "date": "2026-12-02"}],
        "news": [],
        "watch": [],
    }
    b.update(stamps)
    return {"briefs": [b], "available": True}


for name, stamps, want in [
    ("레이더 요약: updatedAt", {"updatedAt": "2026-12-02T08:16:47.994622Z"}, "2026년 12월 2일 17:16:47 KST"),
    ("레이더 요약: generatedAt", {"generatedAt": "2026-12-02T08:16:47Z"}, "2026년 12월 2일 17:16:47 KST"),
]:
    try:
        h = run_radar(brief_fixture(**stamps))
    except Exception as e:  # noqa: BLE001
        print("FAIL", name, "error:", e)
        ok = False
        continue
    if 'class="pubtime"' not in h or want not in h:
        print("  !! FAIL", name, "stamp missing")
        ok = False
    elif not (h.index('class="pubtime"') < h.index('class="eyebrow"')):
        print("  !! FAIL", name, "stamp is not at the top")
        ok = False
    else:
        print(name, "→", want)

h = run_radar(brief_fixture())
if 'class="pubtime"' in h:
    print("  !! FAIL 레이더 요약: 시각이 없는데 표시됨")
    ok = False

print("OK" if ok else "SOME TESTS FAILED")
sys.exit(0 if ok else 1)
