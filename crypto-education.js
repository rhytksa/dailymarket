(function cryptoEducation(){
'use strict';
const groups=[
[['현물 ETF','ETF'],'코인 등 기초자산 가격을 추종하는 상장펀드'],
[['ETP'],'거래소에서 주식처럼 거래되는 투자상품의 통칭'],
[['13F'],'미국 일정 규모 이상 운용사의 분기별 증권 보유 공시'],
[['SEC'],'미국 증권거래위원회'],
[['순유입','순입금'],'들어온 양에서 빠져나간 양을 뺀 값'],
[['순유출','순출금'],'빠져나간 양에서 들어온 양을 뺀 값'],
[['환매'],'투자상품 지분을 돌려주고 자금을 회수하는 것'],
[['거래소 총입금'],'출금을 차감하기 전 거래소에 들어온 코인 총량'],
[['온체인 손실권'],'현재 가격이 마지막 블록체인 이동 가격보다 낮은 상태'],
[['온체인'],'블록체인에 기록된 거래·잔액 등의 데이터'],
[['고래'],'코인을 매우 많이 보유한 지갑 또는 투자자'],
[['레버리지'],'적은 담보로 더 큰 금액을 거래하는 방식'],
[['강제청산','청산'],'담보 부족 등으로 계약이 강제로 종료되는 것'],
[['청산 연쇄','연쇄 청산'],'청산이 가격 변동을 키워 또 다른 청산을 유발하는 현상'],
[['미결제약정(OI)','미결제약정','OI'],'아직 종료되지 않은 선물·옵션 계약의 규모'],
[['롱·숏 비율','롱/숏 비율','롱숏 비율','롱/숏 계정 비율','롱/숏 계정'],'상승·하락 방향 계정이나 포지션의 비율로 집계 기준에 따라 다름'],
[['롱'],'가격 상승을 기대하는 거래 포지션'],
[['숏'],'가격 하락을 기대하는 거래 포지션'],
[['포지션'],'보유하고 있는 매수·매도 계약 상태'],
[['펀딩 APR','펀딩비 APR'],'무기한 선물의 자금 지급률을 연간 기준으로 환산한 수치'],
[['펀딩비','펀딩'],'무기한 선물과 현물 가격 차이를 줄이기 위해 롱·숏 사이에 지급하는 금액'],
[['APR'],'연간 비율로 환산한 수치'],
[['유동성'],'가격을 크게 움직이지 않고 거래할 수 있는 정도'],
[['호가 깊이','호가창 깊이'],'현재 가격 주변에 대기 중인 매수·매도 주문의 규모'],
[['호가'],'거래자가 제시하는 매수·매도 희망 가격'],
[['김치 프리미엄'],'해외 가격을 원화로 환산한 값과 국내 가격의 차이'],
[['BTC 도미넌스','도미넌스'],'전체 코인 시가총액 중 특정 코인의 비중'],
[['시가총액'],'가격에 유통량을 곱한 시장 가치'],
[['공포·탐욕 지수','공포·탐욕지수','공포탐욕지수','공포지수'],'시장 심리를 0~100으로 나타낸 참고 지표'],
[['알트코인'],'비트코인 이외의 코인'],
[['개인키'],'자산 사용 권한을 증명하는 비밀 숫자'],
[['공개키'],'개인키로 만든 서명이 맞는지 확인하는 값'],
[['디지털 서명'],'개인키를 공개하지 않고 거래 권한을 증명하는 기술'],
[['양자내성암호(PQC)','양자내성암호','양자내성 서명','PQC'],'미래 양자컴퓨터 공격에 견디도록 설계된 암호 기술'],
[['메인넷'],'실제 자산 거래가 이뤄지는 운영 블록체인'],
[['합의 체계','합의 서명 체계'],'네트워크 참여자가 유효한 거래 기록에 동의하는 규칙'],
[['스마트계약','스마트 계약'],'블록체인에서 정해진 조건에 따라 실행되는 프로그램'],
[['스테이킹'],'네트워크 검증 등에 코인을 예치하거나 위임하고 보상을 받는 방식'],
[['위험 프리미엄'],'위험을 감수하는 대가로 투자자가 요구하는 추가 수익'],
[['풋옵션'],'정해진 가격에 자산을 팔 수 있는 권리'],
[['콜옵션'],'정해진 가격에 자산을 살 수 있는 권리'],
[['지지선'],'매수세가 유입될 수 있다고 보는 가격대로 하락 방어가 보장되지는 않음'],
[['저항선'],'매도세가 유입될 수 있다고 보는 가격대로 상승 제한이 보장되지는 않음'],
[['손절매'],'손실 확대를 제한하기 위해 자산을 매도하는 것'],
[['UTC'],'협정세계시로 한국시간은 UTC보다 9시간 빠름'],
[['EST'],'미국 동부 표준시로 한국시간보다 14시간 느림'],
[['BQP'],'양자컴퓨터로 제한된 오류 확률 안에서 효율적으로 풀 수 있는 결정 문제의 집합'],
[['BTC'],'비트코인'],[['ETH'],'이더리움'],[['SOL'],'솔라나']
];
const dict=new Map(),seenKeys=new Map();
groups.forEach(([names,desc],i)=>names.forEach(n=>{dict.set(n,desc);seenKeys.set(n,i)}));
const rx=new RegExp([...dict.keys()].sort((a,b)=>b.length-a.length).map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|'),'g');
function prepare(a){
const seen=new Set();
function note(v){
if(typeof v!=='string')return v;
return v.replace(rx,(term,offset,whole)=>{
const prev=whole[offset-1]||'',next=whole[offset+term.length]||'',after=whole.slice(offset+term.length);
if(/^[A-Z0-9]/.test(term)&&/[A-Za-z0-9_]/.test(prev))return term;
if(/[A-Z0-9]$/.test(term)&&/[A-Za-z0-9_]/.test(next))return term;
if((term==='롱'||term==='숏'||term==='호가')&&/[가-힣A-Za-z0-9]/.test(prev))return term;
const group=seenKeys.get(term);if(seen.has(group))return term;
const paren=after.match(/^\s*\(([^()\n]{1,160})\)/);
if(paren&&/[가-힣]/.test(paren[1])){seen.add(group);return term}
seen.add(group);
return term+'('+dict.get(term)+')';
});
}
const list=x=>Array.isArray(x)?x.map(note):x;
const section=s=>({...s,paragraphs:list(s.paragraphs),flow:list(s.flow),after:list(s.after)});
const supplement=d=>d?{...d,intro:note(d.intro),sections:(d.sections||[]).map(section),conclusion:note(d.conclusion)}:d;
const out={...a};
if(a.background)out.background={...a.background,paragraphs:list(a.background.paragraphs)};
out.summary=note(a.summary);
if(a.analysis){out.analysis={...a.analysis,intro:note(a.analysis.intro),items:(a.analysis.items||[]).map(x=>({...x,observed:note(x.observed),event:note(x.event),chain:list(x.chain),explain:note(x.explain),alternative:note(x.alternative),check:note(x.check)}))};}
out.sections=(a.sections||[]).map(section);
out.flowAnalysis=supplement(a.flowAnalysis);
out.securityExplainer=supplement(a.securityExplainer);
if(a.outlook)out.outlook={...a.outlook,stance:note(a.outlook.stance),items:(a.outlook.items||[]).map(x=>({...x,reason:note(x.reason),trigger:note(x.trigger),risk:note(x.risk)}))};
return out;
}
window.MARKET_CRYPTO_EDU={prepare};
})();
