/* Local Mercury PDF statement parser. A source is verified only when
  every transaction reconciles to published totals and daily balances. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;root.CavryonMercury=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const cents=n=>Math.round(n*100);
function money(s){
 const clean=String(s||'').replace(/[\s,$]/g,'').replace(/[−–—]/g,'-');
 if(!/^-?\d+(?:\.\d{2})$/.test(clean))return null;
 const n=Number(clean);return Number.isFinite(n)?n:null;
}
function monthNumber(name){return {jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12}[String(name).slice(0,3).toLowerCase()]||null}
function validateReviewed(entries,document){
 const summary=document.summary,balances=document.dailyBalances;
 const dc=entries.filter(x=>x.amount>0).reduce((n,x)=>n+cents(x.amount),0);
 const wc=entries.filter(x=>x.amount<0).reduce((n,x)=>n+cents(x.amount),0);
 const expected=['opening','deposits','withdrawals','closing'].every(k=>Number.isFinite(summary[k]));
 const totals=expected&&entries.length===document.transactions.length&&dc===cents(summary.deposits)&&wc===cents(summary.withdrawals)&&cents(summary.opening)+dc+wc===cents(summary.closing);
 let n=cents(summary.opening),pos=0,dayMatches=0;
 for(const balance of balances){
  while(pos<entries.length&&entries[pos].day<=balance.day){n+=cents(entries[pos].amount);pos++}
  if(n===cents(balance.balance))dayMatches++;
 }
 return {validated:Boolean(totals&&balances.length>0&&dayMatches===balances.length),totalRows:entries.length,deposits:dc/100,withdrawals:wc/100,dailyMatches:dayMatches,dailyCount:balances.length,closing:summary.closing};
}
function extract(lines){
 if(!Array.isArray(lines))throw Error('Expected PDF text lines');
 const sorted=lines.map((v,i)=>({page:v.page||1,text:String(v.text||v||''),y:Number.isFinite(v.y)?v.y:null,i})).sort((a,b)=>a.page-b.page||(a.y!==null&&b.y!==null?b.y-a.y:a.i-b.i));
 const cover=sorted.filter(x=>x.page===1).map(x=>x.text).join(' ');
 if(!/mercury|choice financial/i.test(cover)||!/beginning balance/i.test(cover)||!/statement balance/i.test(cover))return null;
 const yearMatch=cover.match(/(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+(20\d{2})\s+statement/i);
 const year=yearMatch?Number(yearMatch[1]):null;
 const summary={opening:null,deposits:null,withdrawals:null,closing:null,year};
 const patterns=[['opening',/\bBeginning Balance\s+([−–-]?\$[\d,]+\.\d{2})/i],['withdrawals',/\bTotal withdrawals\s+([−–-]?\$[\d,]+\.\d{2})/i],['deposits',/\bTotal deposits\s+([−–-]?\$[\d,]+\.\d{2})/i],['closing',/\bStatement balance\s+([−–-]?\$[\d,]+\.\d{2})/i]];
 for(const [key,re] of patterns){const m=cover.match(re);if(m)summary[key]=money(m[1])}
 const currency=/[−–-]?\s*\$[\d,]+\.\d{2}/g;
 const transactions=[],dailyBalances=[];let day=null;
 for(const line of sorted){
  if(line.page===1||/Sweep Disclosure|All Transactions|Date \(UTC\)|Banking services provided|Mercury \| help@|^Total\b|^Page\b/i.test(line.text.trim()))continue;
  let text=line.text.trim();
  const date=text.match(/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{1,2})\s+/i);
  if(date){
   const m=monthNumber(date[1]),d=Number(date[2]);
   day=year&&m&&d>=1&&d<=31?year+'-'+String(m).padStart(2,'0')+'-'+String(d).padStart(2,'0'):null;
   text=text.slice(date[0].length).trim();
  }
  if(!day||!text)continue;
  const hits=[...text.matchAll(currency)];
  if(!hits.length||hits.length>2)continue;
  const transactionAmount=money(hits[0][0]),endBalance=hits.length===2?money(hits[1][0]):null;
  if(transactionAmount===null||transactionAmount===0)continue;
  const description=text.slice(0,hits[0].index).replace(/[\uE000-\uF8FF]/g,' ').replace(/\s+/g,' ').trim();
  if(!description||/^(opening balance|closing balance|total withdrawals|total deposits)/i.test(description))continue;
  transactions.push({date:day.slice(0,7),day,description,amount:transactionAmount,page:line.page,source:'mercury-statement'});
  if(endBalance!==null)dailyBalances.push({day,balance:endBalance});
 }
 const depositCents=transactions.filter(t=>t.amount>0).reduce((s,t)=>s+cents(t.amount),0);
 const withdrawalCents=transactions.filter(t=>t.amount<0).reduce((s,t)=>s+cents(t.amount),0);
 const required=['opening','deposits','withdrawals','closing'].every(k=>Number.isFinite(summary[k]));
 const checks=required&&transactions.length>0&&depositCents===cents(summary.deposits)&&withdrawalCents===cents(summary.withdrawals)&&cents(summary.opening)+depositCents+withdrawalCents===cents(summary.closing);
 let running=cents(summary.opening),idx=0,dailyOk=checks;
 for(const x of dailyBalances){
  while(idx<transactions.length&&transactions[idx].day<=x.day){running+=cents(transactions[idx].amount);idx++}
  if(running!==cents(x.balance))dailyOk=false;
 }
 const validated=Boolean(checks&&dailyOk&&dailyBalances.length>0);
 return {recognized:true,transactions,summary,dailyBalances,actual:{deposits:depositCents/100,withdrawals:withdrawalCents/100,closing:required?(cents(summary.opening)+depositCents+withdrawalCents)/100:null},validated,reason:validated?'Statement totals and daily balances match.':'Rows do not reconcile to statement totals and daily balances. Review the extracted transactions.'};
}
return {extract,money,validateReviewed};
});
