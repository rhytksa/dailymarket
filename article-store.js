/* Date-partitioned article store. Legacy reads are temporary until the Mac writer switches. */
(function(){
'use strict';
const names={stock:'articles.js',global:'global-articles.js',crypto:'crypto-articles.js'};
const known=m=>Object.prototype.hasOwnProperty.call(names,m);
const dateOk=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d);
const valid=a=>a&&dateOk(a.date)&&typeof a.title==='string'&&/^[a-z0-9_-]+$/i.test(a.slot||'morning');
const key=a=>a.date+'~'+(a.slot||'morning');
const stamp=v=>{if(typeof v!=='string'||!v)return 0;const s=/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(v)?v.replace(' ','T')+'+09:00':v;return Date.parse(s)||0};
const time=a=>Math.max(stamp(a.publishedAt),stamp(a.updatedAt));
const base=m=>{if(!known(m))throw Error('Unknown market');return 'data/'+m+'/'};
async function response(path){
 const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),15000);
 try{const r=await fetch(new URL(path,location.href),{cache:'no-cache',signal:controller.signal});if(!r.ok)throw Error('HTTP '+r.status+' '+path);return await r.text()}finally{clearTimeout(timer)}
}
async function getIndex(m){
 const x=JSON.parse(await response(base(m)+'index.json'));
 if(x.schemaVersion!==1||!Array.isArray(x.days)||!x.days.length)throw Error('Invalid index');
 const seen=new Set();
 for(const d of x.days){if(!dateOk(d.date)||d.path!==d.date+'.json'||seen.has(d.date)||!Array.isArray(d.entries)||d.count!==d.entries.length||!d.entries.every(a=>valid(a)&&a.date===d.date))throw Error('Invalid index day');seen.add(d.date)}
 return x;
}
async function getDay(m,d){
 const a=JSON.parse(await response(base(m)+d.path));
 if(!Array.isArray(a)||a.length!==d.count||!a.every(x=>valid(x)&&x.date===d.date))throw Error('Invalid date file '+d.path);
 return a;
}
async function old(m){
 const raw=await response(names[m]);
 if(!/^\s*window\.ARTICLES\s*=/.test(raw))throw Error('Invalid legacy format');
 const a=JSON.parse(raw.replace(/^\s*window\.ARTICLES\s*=\s*/,'').replace(/;\s*$/,''));
 if(!Array.isArray(a)||!a.length||!a.every(valid))throw Error('Invalid legacy data');
 return a;
}
function merge(json,legacy){
 const map=new Map(json.map(a=>[key(a),a]));
 for(const a of legacy){const b=map.get(key(a));if(!b||time(a)>time(b))map.set(key(a),a)}
 return [...map.values()];
}
async function loadDays(m,days){
 const out=[];
 for(let i=0;i<days.length;i+=8)out.push(...(await Promise.all(days.slice(i,i+8).map(d=>getDay(m,d)))).flat());
 return out;
}
async function load(m,{summary=false}={}){
 let index;
 try{index=await getIndex(m)}catch(e){console.warn('JSON index unavailable, legacy fallback',e);return old(m)}
 let json;
 try{
   if(summary){
     // Legacy read-state hashes must be based on the full article if no timestamp exists.
     const full=await loadDays(m,index.days.filter(d=>d.entries.some(a=>!time(a))));
     const byKey=new Map(full.map(a=>[key(a),a]));
     json=index.days.flatMap(d=>d.entries.map(a=>byKey.get(key(a))||a));
   }else json=await loadDays(m,index.days);
 }catch(e){if(!index.legacyBridge)throw e;console.warn('Date data unavailable; legacy fallback',e);return old(m)}
 if(!index.legacyBridge)return json;
 try{return merge(json,await old(m))}catch(e){console.warn('Legacy bridge unavailable; using JSON',e);return json}
}
window.MARKET_DATA={load};
})();
