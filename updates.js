(function updatesApp(){
'use strict';
const markets=[
{id:'stock',name:'국내주식',page:'index.html',file:'articles.js'},
{id:'global',name:'해외주식',page:'global.html',file:'global-articles.js'},
{id:'crypto',name:'코인',page:'crypto.html',file:'crypto-articles.js'}];
const current=markets.find(m=>m.id===document.body.dataset.market);
if(!current)return;
const KEY='daily-market-read-v1';
const btn=document.getElementById('market-refresh'),panel=document.getElementById('market-update-notice'),status=document.getElementById('market-update-status');
if(!btn||!panel||!status)return;
const local=Array.isArray(window.ARTICLES)?window.ARTICLES:[];
const snapshot=new Map();
let memory={},pending=null,lastStart=0,storageOK=true,failed=[];
function readState(){try{const x=JSON.parse(localStorage.getItem(KEY)||'{}');if(x&&typeof x==='object'&&!Array.isArray(x))memory={...memory,...x};}catch{storageOK=false;}return memory;}
function save(id,value){const all=readState();all[id]=value;try{localStorage.setItem(KEY,JSON.stringify(all));}catch{storageOK=false;}}
function stamp(v){if(typeof v!=='string'||!v)return 0;const raw=/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(v)?v.replace(' ','T')+'+09:00':v;const t=Date.parse(raw);return Number.isFinite(t)?t:0;}
function hash(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(36);}
function key(a){return a.date+'~'+(a.slot||'morning');}
function version(a){const t=Math.max(stamp(a.publishedAt),stamp(a.updatedAt));return t?String(t):'h:'+hash(JSON.stringify(a));}
function isNew(a,old){if(old===undefined)return true;const v=version(a);if(v===old)return false;if(/^\d+$/.test(v)&&/^\d+$/.test(String(old)))return Number(v)>Number(old);return true;}
function entries(x){return x.filter(a=>a&&typeof a.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(a.date)&&/^[a-z0-9_-]+$/i.test(a.slot||'morning')&&typeof a.title==='string');}
function sorted(a){return a.slice().sort((x,y)=>Math.max(stamp(y.publishedAt),stamp(y.updatedAt))-Math.max(stamp(x.publishedAt),stamp(x.updatedAt))||y.date.localeCompare(x.date));}
function seed(m,remote){const all=readState();if(all[m.id]&&typeof all[m.id]==='object')return;const base=m.id===current.id&&local.length?entries(local):remote;save(m.id,Object.fromEntries(base.map(a=>[key(a),version(a)])));}
function mark(a){if(!a||!a.date)return;const state=readState()[current.id];if(!state)return;const k=key(a);const source=local.find(x=>key(x)===k)||a;if(isNew(source,state[k]))save(current.id,{...state,[k]:version(source)});paint();}
function slotLabel(m,a){if(a.slotLabel)return a.slotLabel;const labels=m.id==='global'?{close:'마감',preopen:'개장 전망',open:'개장 전망',midday:'장중'}:m.id==='crypto'?{morning:'아침',lunch:'점심',midday:'점심',evening:'저녁',afternoon:'저녁',night:'야간'}:{morning:'아침',midday:'장중',lunch:'장중',intraday:'장중',afternoon:'장중',close:'마감'};return labels[a.slot||'morning']||a.slot||'아침';}
function url(m,a){const u=new URL(m.page,location.href);u.searchParams.set('refresh',String(Date.now()));if(a)u.hash=key(a);return u.href;}
function paint(){
const all=readState();const notices=[];
for(const m of markets){const data=snapshot.get(m.id);const unread=data?sorted(data.filter(a=>isNew(a,all[m.id]?.[key(a)]))):[];const link=document.querySelector('[data-update-market="'+m.id+'"]');if(link){const badge=link.querySelector('.market-new');if(badge){badge.hidden=!unread.length;badge.textContent=unread.length>1?'NEW '+unread.length:'NEW';}link.setAttribute('aria-label',m.name+(unread.length?' 새 기사 또는 수정 '+unread.length+'건':''));if(unread.length)link.href=url(m,unread[0]);else link.href='./'+m.page;}
if(unread.length)notices.push({m,a:unread[0],count:unread.length});}
panel.replaceChildren();panel.hidden=!notices.length;if(notices.length){const heading=document.createElement('strong');heading.textContent='🔔 새 기사 또는 수정된 기사';panel.append(heading);for(const {m,a,count} of notices){const el=document.createElement('a');el.href=url(m,a);el.className='market-update-link';el.textContent=m.name+' · '+a.date+' '+slotLabel(m,a)+' — '+a.title+(count>1?' 외 '+(count-1)+'건':'');panel.append(el);}}
return notices;
}
function formatTime(){return new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(new Date());}
async function load(m){
const u=new URL(m.file,location.href);u.searchParams.set('_check',String(Date.now()));
const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),12000);
try{const res=await fetch(u.href,{cache:'no-store',signal:controller.signal});if(!res.ok)throw Error('HTTP '+res.status);
const raw=await res.text();if(!/^\s*window\.ARTICLES\s*=/.test(raw))throw Error('Unexpected article format');
const data=JSON.parse(raw.replace(/^\s*window\.ARTICLES\s*=\s*/,'').replace(/;\s*$/,''));
if(!Array.isArray(data)||!data.length)throw Error('Missing articles');
const list=entries(data);if(!list.length)throw Error('No valid articles');return list;
}finally{clearTimeout(timer);}
}
function check(manual=false){
if(pending)return pending;if(!manual&&Date.now()-lastStart<15000)return Promise.resolve(null);
lastStart=Date.now();btn.disabled=true;btn.textContent='확인 중…';status.textContent='세 시장의 최신 기사 확인 중…';
pending=(async()=>{const results=await Promise.allSettled(markets.map(load));failed=[];results.forEach((res,i)=>{const m=markets[i];if(res.status==='fulfilled'){seed(m,res.value);snapshot.set(m.id,res.value);}else failed.push(m.name);});
const notices=paint();status.textContent='최근 확인 '+formatTime()+' KST · '+(failed.length?'조회 실패: '+failed.join(', '):notices.length?'새 글 '+notices.reduce((n,x)=>n+x.count,0)+'건':'새 글 없음')+(!storageOK?' · 읽음 상태는 현재 탭에만 유지':'');
return results;
})().finally(()=>{pending=null;btn.disabled=false;btn.textContent='↻ 새로고침';});
return pending;
}
btn.addEventListener('click',async()=>{const result=await check(true);if(!result)return;const remote=snapshot.get(current.id);if(!failed.includes(current.name)&&remote){const before=new Map(entries(local).map(a=>[key(a),version(a)]));if(remote.some(a=>isNew(a,before.get(key(a))))){const u=new URL(location.href);u.searchParams.set('refresh',String(Date.now()));location.replace(u.href);}}});
window.MARKET_UPDATES={read:mark,check};
if(local.length){seed(current,entries(local));snapshot.set(current.id,entries(local));}
window.addEventListener('storage',e=>{if(e.key===KEY)paint();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)check();});
window.addEventListener('focus',()=>{if(!document.hidden)check();});
setInterval(()=>{if(!document.hidden)check();},60000);
window.addEventListener('pageshow',()=>{if(!document.hidden)check();});
if(document.readyState==='complete')check();else window.addEventListener('load',()=>check(),{once:true});
})();
