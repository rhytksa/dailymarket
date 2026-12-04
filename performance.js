(function(){
'use strict';
const data=window.PERFORMANCE_DATA;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const stamp=v=>{const n=Date.parse(v);return Number.isFinite(n)?n:null};
const fmt=v=>stamp(v)===null?'—':new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(new Date(v));
const valid=p=>p&&typeof p.price==='number'&&Number.isFinite(p.price)&&p.price>0&&stamp(p.at)!==null&&typeof p.source==='string'&&/^https?:\/\//i.test(p.source);
const baseline=e=>valid(e.baseline)&&stamp(e.baseline.at)>stamp(e.recommendedAt)?e.baseline:null;
const point=(e,d)=>{const b=baseline(e),p=e.observations?.[d];return b&&valid(p)&&stamp(p.at)>=stamp(b.at)+d*86400000?p:null};
const ret=(e,d)=>{const p=point(e,d),b=baseline(e);return p?(p.price/b.price-1)*100:null};
const price=(p,e)=>p?esc(new Intl.NumberFormat('ko-KR',{style:'currency',currency:e.currency,maximumFractionDigits:e.currency==='KRW'?0:6}).format(p.price)):'';
const link=p=>'<a href="'+esc(p.source)+'" target="_blank" rel="noopener noreferrer">출처</a>';
const signed=n=>(n>0?'+':'')+n.toFixed(2)+'%';
const cell=(e,d)=>{const b=baseline(e),p=point(e,d),n=ret(e,d);if(n===null)return '<span class="muted">'+(!b?'기준가 대기':Date.now()<stamp(b.at)+d*86400000?'기간 미도래':'자료 확인 대기')+'</span>';return '<strong class="'+(n>0?'up':n<0?'down':'')+'">'+signed(n)+'</strong><br><small>'+price(p,e)+'<br>'+esc(fmt(p.at))+'<br>'+link(p)+'</small>'};
const names={KR:'국내 주식',US:'미국 주식',CRYPTO:'코인'};
function show(root,market='all'){
if(!data||!Array.isArray(data.entries)){root.innerHTML='<h1>관심 종목 성과 기록</h1><p>성과 데이터를 불러오지 못했습니다.</p>';return}
root.innerHTML='<div class="eyebrow">PERFORMANCE</div><h1>관심 종목 성과 기록</h1><p>기사에서 제시한 관심 종목의 실제 가격 변화를 기록합니다. 조건부 관심 의견의 사후 검증이며 실제 투자 계좌의 수익률은 아닙니다.</p><div class="panel"><strong>집계 기준</strong><p class="muted" style="margin:8px 0 0">추천 공개 이후 첫 정규장 종가(코인은 UTC 일봉 마감)를 기준가로 사용합니다. 기준가 시각부터 1·7·30일(달력일)이 지난 뒤 최초 정규장 종가 또는 UTC 일봉 마감 가격을 비교합니다. 휴장 시 다음 거래일을 사용합니다. 현지 통화 기준 가격 수익률이며 배당·환율·수수료·세금은 제외합니다. 주식분할 등 가격 단절은 동일 주식수 기준으로 검증하며 검증 불가 시 집계하지 않습니다. 확인된 가격과 출처만 기록하며 기사 업데이트 때 갱신합니다.</p></div><div class="perf-controls"><label>시장 <select id="perf-market"><option value="all">전체</option><option value="KR">국내 주식</option><option value="foreign">해외 주식</option><option value="US">미국 주식</option><option value="CRYPTO">코인</option></select></label><label>종목 검색 <input id="perf-q" placeholder="종목명 또는 티커"></label></div><div id="perf-stats"></div><div id="perf-table"></div><p class="muted">상승 비율은 관찰 완료 건 중 양의 수익률 비중입니다. 동일 종목을 다른 날짜에 제시한 경우 별도 기록이며 포트폴리오 수익률이나 매수 신호 적중률이 아닙니다.</p>';
root.querySelector('#perf-market').value=market;
const draw=()=>{const m=root.querySelector('#perf-market').value,q=root.querySelector('#perf-q').value.trim().toLowerCase();const a=data.entries.filter(e=>(m==='all'||e.market===m||(m==='foreign'&&e.market!=='KR'&&e.market!=='CRYPTO'))&&[e.name,e.symbol].join(' ').toLowerCase().includes(q)).sort((x,y)=>stamp(y.recommendedAt)-stamp(x.recommendedAt));
root.querySelector('#perf-stats').innerHTML='<div class="perf-stats">'+[1,7,30].map(d=>{const v=a.map(e=>ret(e,d)).filter(n=>n!==null);const mean=v.length?v.reduce((s,n)=>s+n,0)/v.length:null;const wins=v.filter(n=>n>0).length;return '<div class="metric"><small>'+d+'일 평균 수익률</small><strong class="'+(mean>0?'up':mean<0?'down':'')+'">'+(mean===null?'집계 대기':signed(mean))+'</strong><small>완료 '+v.length+'/'+a.length+'건 · 상승 비율 '+(v.length?(wins/v.length*100).toFixed(1)+'%':'—')+'</small></div>'}).join('')+'</div>';
root.querySelector('#perf-table').innerHTML='<p class="muted">총 '+a.length+'건 · 기준가 확보 '+a.filter(e=>baseline(e)).length+'건</p>'+(a.length?'<div class="table-wrap"><table class="perf-table"><thead><tr><th>종목 / 최초 관심 시각</th><th>기준 가격</th><th>1일</th><th>7일</th><th>30일</th></tr></thead><tbody>'+a.map(e=>{const b=baseline(e);const raw=String(e.article||'');const url=/^(index|global|crypto)\.html#\d{4}-\d{2}-\d{2}~[a-z0-9_-]+$/i.test(raw)?'./'+esc(raw):(e.market==='CRYPTO'?'./crypto.html':e.market==='KR'?'./index.html':'./global.html')+'#'+encodeURIComponent(e.date)+'~'+encodeURIComponent(e.slot||'morning');return '<tr><td><strong>'+esc(e.name)+'</strong> <small>'+esc(e.symbol)+'</small><br><small>'+esc(names[e.market]||e.market)+' · '+esc(e.view)+'</small><br><small>'+esc(fmt(e.recommendedAt))+' KST</small><br><a href="'+url+'">원래 기사</a></td><td>'+(b?'<strong>'+price(b,e)+'</strong><br><small>'+esc(fmt(b.at))+'<br>'+link(b)+'</small>':'<span class="muted">확인 대기</span>')+'</td>'+[1,7,30].map(d=>'<td>'+cell(e,d)+'</td>').join('')+'</tr>'}).join('')+'</tbody></table></div>':'<p>해당하는 기록이 없습니다.</p>')};
root.querySelector('#perf-market').onchange=draw;root.querySelector('#perf-q').oninput=draw;draw();
}
window.MARKET_PERFORMANCE={show};
})();