/* 장세 레이더(ourstock) 연동 — dailymarket 홈페이지용 */
(function () {
  'use strict';

  var SRC = 'https://rhytksa.github.io/ourstock/brief.json';
  var HOME = 'https://rhytksa.github.io/ourstock/';
  var METRICS = {
    kospi: { name: '코스피', region: '한국 주식', unit: '', decimals: 2 },
    sp500: { name: 'S&P 500', region: '미국 주식', unit: '', decimals: 2 },
    usdkrw: { name: '원·달러', region: '환율', unit: '원', decimals: 2 },
    vix: { name: 'VIX', region: '미국 변동성', unit: '', decimals: 2 }
  };
  var ORDER = ['kospi', 'sp500', 'usdkrw', 'vix'];
  var REGIONS = ['전체', '한국', '미국', '정책', '공시'];

  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var safeurl = function (s) {
    try {
      var u = new URL(s);
      return u.protocol === 'https:' || u.protocol === 'http:' ? esc(u.href) : '#';
    } catch (e) { return '#'; }
  };
  var num = function (v, d) {
    if (v == null || !isFinite(v)) return '—';
    return Number(v).toLocaleString('ko-KR', {
      minimumFractionDigits: d == null ? 2 : d,
      maximumFractionDigits: d == null ? 2 : d
    });
  };
  var pct = function (n) { return (n > 0 ? '+' : '') + Number(n).toFixed(2) + '%'; };
  var cls = function (n) { return n > 0 ? 'up' : n < 0 ? 'down' : ''; };
  var arrow = function (n) { return n > 0 ? '▲' : n < 0 ? '▼' : '–'; };
  var chg = function (m) { return m && m.previous ? (m.value / m.previous - 1) * 100 : null; };
  var shortDate = function (s) { return String(s || '').slice(5).replace('-', '.'); };
  var koDate = function (s) {
    try {
      return new Intl.DateTimeFormat('ko-KR', {
        timeZone: 'Asia/Seoul', year: 'numeric', month: 'long', day: 'numeric', weekday: 'short'
      }).format(new Date(s + 'T12:00:00+09:00'));
    } catch (e) { return s; }
  };
  var KST_MS = 9 * 36e5;
  var pad2 = function (n) { return String(n).padStart(2, '0'); };
  var kstStamp = function (iso, full) {
    var t = Date.parse(String(iso == null ? '' : iso).replace(' ', 'T'));
    if (!isFinite(t)) return '';
    var d = new Date(t + KST_MS);
    return (full ? d.getUTCFullYear() + '년 ' : '') + (d.getUTCMonth() + 1) + '월 ' + d.getUTCDate() + '일 '
      + pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes()) + ':' + pad2(d.getUTCSeconds()) + ' KST';
  };
  var koTime = function (iso) { return kstStamp(iso, false); };
  var todayKST = function () {
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit'
      }).format(new Date());
    } catch (e) { return ''; }
  };
  var daysSince = function (asOf) {
    var t = todayKST();
    if (!t) return 0;
    return Math.round((Date.parse(t + 'T00:00:00Z') - Date.parse(asOf + 'T00:00:00Z')) / 864e5);
  };

  var state = null;
  var pending = null;
  function load() {
    if (state) return Promise.resolve(state);
    if (pending) return pending;
    var opts = { cache: 'no-store' };
    try { if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) opts.signal = AbortSignal.timeout(12000); } catch (e) {}
    pending = fetch(SRC, opts)
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (d) {
        if (!d || !Array.isArray(d.briefs) || !d.briefs.length) throw new Error('empty');
        state = {
          briefs: d.briefs.slice().sort(function (a, b) { return b.asOf.localeCompare(a.asOf); }),
          available: d.available !== false,
          fetchedAt: Date.now()
        };
        return state;
      })
      .catch(function (e) { pending = null; throw e; });
    return pending;
  }

  function signal(m) {
    var c = function (k) {
      var x = null;
      for (var i = 0; i < m.length; i++) if (m[i].key === k) x = m[i];
      return x ? chg(x) : null;
    };
    var t = c('kospi'), n = c('sp500'), v = null;
    for (var i = 0; i < m.length; i++) if (m[i].key === 'vix') v = m[i];
    return {
      trend: t === null || n === null ? '방향 판단 보류' : (t > 0.2 && n > 0.2 ? '한·미 동반 상승' : (t < -0.2 && n < -0.2 ? '한·미 동반 하락' : '한·미 흐름 혼조')),
      vol: v ? (v.value >= 30 ? '변동성 매우 높음' : v.value >= 25 ? '변동성 높음' : v.value >= 20 ? '변동성 보통' : '변동성 낮음') : '변동성 자료 없음',
      elevated: !!v && v.value >= 25
    };
  }

  function metricCard(b, key) {
    var info = METRICS[key], m = null;
    for (var i = 0; i < b.metrics.length; i++) if (b.metrics[i].key === key) m = b.metrics[i];
    if (!m) {
      return '<div class="metric"><small>' + esc(info.name) + '</small><strong>—</strong><span class="muted">자료 없음</span></div>';
    }
    var c = chg(m);
    return '<div class="metric"><small>' + esc(info.name) + ' · ' + esc(info.region) + '</small>'
      + '<strong>' + num(m.value, info.decimals) + esc(info.unit) + '</strong>'
      + (c === null
        ? '<span class="muted">변동 자료 없음</span>'
        : '<span class="' + cls(c) + '">' + arrow(c) + ' ' + pct(c) + '</span>')
      + '<br><small class="muted">' + esc(shortDate(m.date)) + ' 기준</small></div>';
  }

  function series(briefs, sel, key) {
    var map = new Map(), i, j, m, pts;
    for (i = briefs.length - 1; i >= 0; i--) {
      if (briefs[i].asOf > sel.asOf) continue;
      m = null;
      for (j = 0; j < briefs[i].metrics.length; j++) if (briefs[i].metrics[j].key === key) m = briefs[i].metrics[j];
      if (!m) continue;
      pts = m.points || [];
      for (j = 0; j < pts.length; j++) map.set(pts[j].date, pts[j].value);
      map.set(m.date, m.value);
    }
    var arr = Array.from(map.entries()).sort(function (a, b) { return a[0].localeCompare(b[0]); });
    return arr.map(function (e) { return { date: e[0], value: e[1] }; });
  }

  function chartSvg(data, label) {
    var W = 516, H = 168, T = 12, B = 18, L = 8, R = 8;
    if (data.length < 2) return '<p class="muted" style="margin:0">확인된 시계열이 없습니다.</p>';
    var vals = data.map(function (d) { return d.value; });
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    var pad = Math.max(hi - lo, hi * 0.012);
    lo -= pad * 0.35; hi += pad * 0.35;
    var x = function (i) { return L + (W - L - R) * i / Math.max(data.length - 1, 1); };
    var y = function (v) { return T + (H - T - B) * (1 - (v - lo) / (hi - lo)); };
    var pts = data.map(function (d, i) { return [x(i), y(d.value)]; });
    var line = pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' ');
    var area = line + ' L' + pts[pts.length - 1][0].toFixed(1) + ' ' + (H - B) + ' L' + pts[0][0].toFixed(1) + ' ' + (H - B) + ' Z';
    var grid = '';
    for (var g = 0; g < 4; g++) {
      var gy = T + (H - T - B) * g / 3;
      grid += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + gy.toFixed(1) + '" y2="' + gy.toFixed(1) + '" style="stroke:var(--line)" stroke-dasharray="2 4"/>';
    }
    var last = pts[pts.length - 1];
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" role="img" aria-label="' + esc(label) + ' 종가 추이, ' + esc(data[0].date) + '부터 ' + esc(data[data.length - 1].date) + '까지">'
      + '<defs><linearGradient id="radarFill" x1="0" x2="0" y1="0" y2="1">'
      + '<stop offset="0%" style="stop-color:var(--accent);stop-opacity:.28"/>'
      + '<stop offset="100%" style="stop-color:var(--accent);stop-opacity:.02"/>'
      + '</linearGradient></defs>'
      + grid
      + '<path d="' + area + '" fill="url(#radarFill)"/>'
      + '<path d="' + line + '" fill="none" style="stroke:var(--accent)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>'
      + '<circle cx="' + last[0].toFixed(1) + '" cy="' + last[1].toFixed(1) + '" r="3.5" style="fill:var(--accent)"/>'
      + '<text class="axis-lbl" x="' + L + '" y="' + (H - 4) + '" style="fill:var(--muted);font-size:11px">' + esc(shortDate(data[0].date)) + '</text>'
      + '<text class="axis-lbl" x="' + (W - R) + '" y="' + (H - 4) + '" text-anchor="end" style="fill:var(--muted);font-size:11px">' + esc(shortDate(data[data.length - 1].date)) + '</text>'
      + '</svg>';
  }

  function strip(el) {
    if (!el) return;
    load().then(function (data) {
      var b = data.briefs[0];
      var items = ORDER.map(function (k) {
        var m = null;
        for (var i = 0; i < b.metrics.length; i++) if (b.metrics[i].key === k) m = b.metrics[i];
        if (!m) return '';
        var c = chg(m);
        return '<span class="rs-item"><small>' + esc(METRICS[k].name) + '</small>'
          + '<b>' + num(m.value, METRICS[k].decimals) + esc(METRICS[k].unit) + '</b>'
          + (c === null ? '' : '<em class="' + cls(c) + '">' + arrow(c) + ' ' + num(Math.abs(c)) + '%</em>')
          + '</span>';
      }).join('');
      el.innerHTML = '<a class="radar-strip" href="#radar">'
        + '<span class="rs-head">지금 시장 <small>' + esc(koDate(b.asOf)) + ' 기준</small></span>'
        + '<span class="rs-grid">' + items + '</span>'
        + '<span class="rs-more">장세 레이더 전체 보기 →</span></a>';
    }).catch(function () {
      el.innerHTML = '<a class="radar-strip" href="#radar"><span class="rs-head">지금 시장</span>'
        + '<span class="rs-fail">시장 지표를 불러오지 못했습니다. 장세 레이더에서 확인하세요 →</span></a>';
    });
  }

  function view(el) {
    el.innerHTML = '<div class="eyebrow">MARKET RADAR</div><h1>지금 시장은</h1>'
      + '<div class="panel muted">장세 레이더 데이터를 불러오는 중입니다…</div>';
    load().then(function (data) {
      var briefs = data.briefs;
      var idx = 0, days = 10, ser = 'kospi', region = '전체', expanded = false;

      var draw = function () {
        var b = briefs[idx], sg = signal(b.metrics);
        var showStale = idx === 0 && daysSince(b.asOf) >= 4;
        var notice = showStale
          ? '<div class="notice">최근 브리핑이 갱신되지 않았습니다. 아래 지표의 기준일을 확인하세요.</div>'
          : (idx === 0 && !data.available ? '<div class="notice">최신 자동 집계를 불러오지 못해 저장된 브리핑을 보여줍니다.</div>' : '');

        var dates = briefs.map(function (x) {
          return '<option value="' + esc(x.asOf) + '"' + (x.asOf === b.asOf ? ' selected' : '') + '>' + esc(koDate(x.asOf)) + '</option>';
        }).join('');

        var news = (b.news || []).filter(function (n) { return region === '전체' || n.region === region; });
        var shown = expanded ? news : news.slice(0, 6);
        var newsHtml = shown.map(function (n) {
          return '<li><div class="rn-top"><span class="tag">' + esc(n.region) + '</span>'
            + '<small class="muted">' + esc(n.source) + ' · ' + esc(shortDate(n.date)) + '</small></div>'
            + '<a href="' + safeurl(n.url) + '" target="_blank" rel="noopener noreferrer">' + esc(n.title) + '</a>'
            + (n.impact ? '<p>' + esc(n.impact) + '</p>' : '') + '</li>';
        }).join('');

        var watch = (b.watch || []).map(function (w) {
          var title = w.url
            ? '<a href="' + safeurl(w.url) + '" target="_blank" rel="noopener noreferrer">' + esc(w.title) + '</a>'
            : '<strong>' + esc(w.title) + '</strong>';
          return '<div class="archive-item">' + title + (w.detail ? '<div class="muted">' + esc(w.detail) + '</div>' : '') + '</div>';
        }).join('') || '<p class="muted">확인된 관찰 항목이 없습니다.</p>';

        var data1 = series(briefs, b, ser).slice(-days);
        var period = data1.length > 1 ? (data1[data1.length - 1].value / data1[0].value - 1) * 100 : null;

        var chips = function (attr, list, cur) {
          return list.map(function (o) {
            return '<button type="button" ' + attr + '="' + esc(o.v) + '" aria-pressed="' + (String(o.v) === String(cur)) + '">' + esc(o.t) + '</button>';
          }).join('');
        };

        el.innerHTML = '<div class="eyebrow">MARKET RADAR · 자동 집계</div><h1>지금 시장은</h1>'
          + '<p class="muted" style="margin-top:-4px">한국·미국 증시와 환율, 변동성을 자동으로 모아 정리합니다. 기사와 함께 참고용으로 보세요.</p>'
          + '<div class="radar-meta"><label class="muted">브리핑 날짜 <select id="radar-date" aria-label="브리핑 날짜">' + dates + '</select></label>'
          + '<span class="muted">확인 시각 ' + esc(koTime(b.updatedAt)) + '</span>'
          + '<a href="' + HOME + '" target="_blank" rel="noopener noreferrer">장세 레이더 원본 ↗</a></div>'
          + notice
          + '<div class="radar-signals">'
          + '<div class="signal"><span>주가 방향</span><strong>' + esc(sg.trend) + '</strong></div>'
          + '<div class="signal"><span>미국 변동성</span><strong' + (sg.elevated ? ' class="elevated"' : '') + '>' + esc(sg.vol) + '</strong></div>'
          + '</div>'
          + '<div class="metrics four">' + ORDER.map(function (k) { return metricCard(b, k); }).join('') + '</div>'
          + '<figure class="panel" style="margin-top:22px">'
          + '<div class="chart-head"><div><strong>' + esc(METRICS[ser].name) + ' 흐름</strong>'
          + '<small class="muted" style="display:block">종가 · 최근 ' + data1.length + '거래일</small></div>'
          + '<div class="chips" style="margin:0">'
          + chips('data-series', [{ v: 'kospi', t: '코스피' }, { v: 'sp500', t: 'S&P 500' }], ser)
          + chips('data-days', [{ v: 10, t: '10일' }, { v: 30, t: '30일' }], days)
          + '</div></div>'
          + '<div class="spark">' + chartSvg(data1, METRICS[ser].name) + '</div>'
          + '<figcaption class="muted" style="font-size:13px">최근 값 <b>' + (data1.length ? num(data1[data1.length - 1].value) : '—') + '</b>'
          + (period === null ? '' : ' · 기간 등락 <span class="' + cls(period) + '">' + pct(period) + '</span>') + '</figcaption>'
          + '</figure>'
          + '<div class="summary" style="margin-top:24px"><strong>시장 판단</strong><p style="margin-top:6px"><b>' + esc(b.title) + '</b><br>' + esc(b.summary) + '</p></div>'
          + '<h2>다음에 볼 변수</h2>' + watch
          + '<h2>시장 뉴스 및 정책·공시</h2>'
          + '<div class="chips" role="group" aria-label="뉴스 구분">' + chips('data-region', REGIONS.map(function (r) { return { v: r, t: r }; }), region) + '</div>'
          + (news.length ? '<ul class="radar-news">' + newsHtml + '</ul>' : '<p class="muted">해당 구분의 뉴스가 없습니다.</p>')
          + (!expanded && news.length > 6 ? '<button type="button" id="radar-more">뉴스 ' + news.length + '건 모두 보기</button>' : '')
          + '<p class="editor-note">자동 수집·요약이며 투자 권유가 아닙니다. 각 지표는 표시된 거래일 기준이고, 시장 영향 설명은 제목 기반 참고 설명입니다. 원본: <a href="' + HOME + '" target="_blank" rel="noopener noreferrer">장세 레이더</a>.</p>';

        var ds = el.querySelector('#radar-date');
        if (ds) ds.onchange = function (e) {
          var i = -1;
          for (var j = 0; j < briefs.length; j++) if (briefs[j].asOf === e.target.value) i = j;
          if (i >= 0) { idx = i; region = '전체'; expanded = false; draw(); }
        };
        Array.prototype.forEach.call(el.querySelectorAll('[data-days]'), function (btn) {
          btn.onclick = function () { days = Number(btn.getAttribute('data-days')); draw(); };
        });
        Array.prototype.forEach.call(el.querySelectorAll('[data-series]'), function (btn) {
          btn.onclick = function () { ser = btn.getAttribute('data-series'); draw(); };
        });
        Array.prototype.forEach.call(el.querySelectorAll('[data-region]'), function (btn) {
          btn.onclick = function () { region = btn.getAttribute('data-region'); draw(); };
        });
        var more = el.querySelector('#radar-more');
        if (more) more.onclick = function () { expanded = true; draw(); };
      };
      draw();
    }).catch(function () {
      el.innerHTML = '<div class="eyebrow">MARKET RADAR</div><h1>지금 시장은</h1>'
        + '<div class="notice">장세 레이더 데이터를 불러오지 못했습니다. 잠시 후 새로고침하거나 원본 대시보드에서 확인해 주세요.</div>'
        + '<p><a href="' + HOME + '" target="_blank" rel="noopener noreferrer">장세 레이더 원본 열기 ↗</a></p>';
    });
  }

  function summarySlot(el, date) {
    if (!el) return;
    el.innerHTML = '<div class="panel muted">장 요약을 불러오는 중입니다…</div>';
    load().then(function (data) {
      var b = null, i;
      for (i = 0; i < data.briefs.length; i++) if (data.briefs[i].asOf === date) b = data.briefs[i];
      if (!b) {
        el.innerHTML = '<div class="empty-state"><strong>이 날짜의 장 요약이 아직 없습니다.</strong>'
          + '<p class="muted" style="margin:6px 0 0">시장 지표는 최근 거래일 기준으로 자동 집계됩니다. '
          + '<a href="#radar">장세 레이더</a>에서 최신 요약을 보거나 '
          + '<a href="' + HOME + '" target="_blank" rel="noopener noreferrer">원본 대시보드</a>를 확인하세요.</p></div>';
        return;
      }
      var sg = signal(b.metrics);
      var watch = (b.watch || []).map(function (w) {
        var t = w.url ? '<a href="' + safeurl(w.url) + '" target="_blank" rel="noopener noreferrer">' + esc(w.title) + '</a>' : '<strong>' + esc(w.title) + '</strong>';
        return '<li>' + t + (w.detail ? ' — ' + esc(w.detail) : '') + '</li>';
      }).join('');
      el.innerHTML = '<article>' + ((b.updatedAt || b.generatedAt) ? '<div class="pubtime"><span class="pubtime-k">집계</span><time datetime="' + esc(b.updatedAt || b.generatedAt) + '">' + esc(kstStamp(b.updatedAt || b.generatedAt, true)) + '</time></div>' : '') + '<div class="eyebrow">장 요약 · MARKET RADAR · ' + esc(koDate(b.asOf)) + '</div>'
        + '<h1>' + esc(b.title) + '</h1>'
        + '<p class="muted">' + esc(sg.trend) + ' · ' + esc(sg.vol) + ' · 확인 시각 ' + esc(koTime(b.updatedAt)) + '</p>'
        + '<div class="metrics four">' + ORDER.map(function (k) { return metricCard(b, k); }).join('') + '</div>'
        + '<div class="summary"><strong>오늘의 장 정리</strong><p>' + esc(b.summary) + '</p></div>'
        + (watch ? '<h2>다음에 볼 변수</h2><ul class="radar-watch">' + watch + '</ul>' : '')
        + '<p class="editor-note">자동 수집·요약이며 투자 권유가 아닙니다. 각 지표는 표시된 거래일 기준입니다. '
        + '<a href="#radar">장세 레이더 전체 보기</a> · <a href="' + HOME + '" target="_blank" rel="noopener noreferrer">원본 대시보드</a></p></article>';
    }).catch(function () {
      el.innerHTML = '<div class="empty-state"><strong>장 요약을 불러오지 못했습니다.</strong>'
        + '<p class="muted" style="margin:6px 0 0">잠시 후 새로고침하거나 <a href="' + HOME + '" target="_blank" rel="noopener noreferrer">장세 레이더 원본</a>에서 확인하세요.</p></div>';
    });
  }

  window.RADAR = {
    view: view,
    strip: strip,
    slot: summarySlot,
    source: SRC,
    dates: function () {
      return load().then(function (data) { return data.briefs.map(function (b) { return b.asOf; }); });
    }
  };
})();
