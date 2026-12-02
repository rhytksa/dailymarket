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


def art(date, slot=None, label=None):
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

print("OK" if ok else "SOME TESTS FAILED")
sys.exit(0 if ok else 1)
