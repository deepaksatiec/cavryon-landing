/* Cavryon financial-health calculation primitives.
   Input values are illustrative or user-provided. This is NOT accounting software. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  root.CavryonFinance=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const aliases={
 bank:{dates:['date','transactiondate','posteddate'],amount:['amount','transactionamount','netamount'],credit:['credit','deposit'],debit:['debit','withdrawal']},
 shopify:{dates:['createdat','created_at','date','processedat','processed_at'],amount:['totalprice','total_price','total']},
 meta:{dates:['datestart','date_start','day','date'],amount:['spend','amountspent','amount_spent']},
 payouts:{dates:['date','payoutdate','payout_date','issuedat'],amount:['amount','net','netamount','net_amount']}
};
const norm=s=>String(s??'').toLowerCase().replace(/[^a-z0-9]/g,'');
function csvRows(text){
 const records=[];let row=[],cell='',quoted=false;
 text=String(text||'').replace(/^\uFEFF/,'');
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(c==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}
  else if(c===','&&!quoted){row.push(cell);cell='';}
  else if((c==='\r'||c==='\n')&&!quoted){
   if(c==='\r'&&text[i+1]==='\n')i++;
   row.push(cell);if(row.some(x=>x.trim()))records.push(row);row=[];cell='';
  }else cell+=c;
 }
 if(quoted)throw new Error('CSV contains an unmatched quotation mark.');
 row.push(cell);if(row.some(x=>x.trim()))records.push(row);
 if(!records.length)throw new Error('CSV is empty.');
 const headers=records.shift().map(norm);
 if(new Set(headers).size!==headers.length)throw new Error('CSV contains duplicate header names.');
 return {headers,rows:records.map(r=>Object.fromEntries(headers.map((h,i)=>[h,r[i]??''])))};
}
function pick(r,keys){for(const k of keys){const v=r[norm(k)];if(v!==undefined&&String(v).trim()!=='')return v;}return null;}
function amount(v){if(v===null||v===undefined||String(v).trim()==='')return NaN;
 const s=String(v).trim();const neg=/^\(.*\)$/.test(s);const cleaned=s.replace(/[$,()\s]/g,'');
 if(!/^[-+]?\d+(\.\d+)?$/.test(cleaned))return NaN;
 const n=Number(cleaned);return neg?-n:n;
}
function month(value){
 const s=String(value||'').trim();
 const iso=s.match(/^(\d{4})[-/](\d{1,2})(?:[-/](\d{1,2}))?/);
 if(iso){
  const y=+iso[1],m=+iso[2],day=iso[3]?+iso[3]:1;
  const d=new Date(Date.UTC(y,m-1,day));
  return d.getUTCFullYear()===y&&d.getUTCMonth()===m-1&&d.getUTCDate()===day?y+'-'+String(m).padStart(2,'0'):null;
 }
 const us=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
 if(us){
  const m=+us[1],day=+us[2],y=+us[3],d=new Date(Date.UTC(y,m-1,day));
  return d.getUTCFullYear()===y&&d.getUTCMonth()===m-1&&d.getUTCDate()===day?y+'-'+String(m).padStart(2,'0'):null;
 }
 return null;
}
function isoDay(input){
 const value=String(input||'').trim();
 const iso=value.match(/^(\d{4})-(\d{2})-(\d{2})/);
 const us=value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
 let y,m,d;
 if(iso){y=+iso[1];m=+iso[2];d=+iso[3]}
 else if(us){y=+us[3];m=+us[1];d=+us[2]}
 else return null;
 const time=Date.UTC(y,m-1,d),check=new Date(time);
 return check.getUTCFullYear()===y&&check.getUTCMonth()===m-1&&check.getUTCDate()===d?new Date(time).toISOString().slice(0,10):null;
}
function parseSource(type,text){
 const spec=aliases[type];if(!spec)throw new Error('Unsupported file type.');
 const parsed=csvRows(text);
 const has=(names)=>names.some(n=>parsed.headers.includes(norm(n)));
 if(!has(spec.dates))throw new Error('Missing date column for '+type+'.');
 if(!has(spec.amount)&&!(type==='bank'&&has(spec.credit)&&has(spec.debit))){
  throw new Error('Missing amount column for '+type+'.');
 }
 const entries=[];let rejected=0,skipped=0;
 for(const r of parsed.rows){
  // Shopify's orders export repeats orders on line-item rows with blank Total.
  if(type==='shopify'&&pick(r,spec.amount)===null){skipped++;continue;}
  const date=month(pick(r,spec.dates));let value;
  if(type==='bank'){
   const direct=pick(r,spec.amount);
   if(direct!==null)value=amount(direct);
   else{
    const credit=pick(r,spec.credit),debit=pick(r,spec.debit);
    value=(credit===null?0:amount(credit))-(debit===null?0:amount(debit));
   }
  }else value=amount(pick(r,spec.amount));
  if(!date||!Number.isFinite(value)){rejected++;continue}
  const day=isoDay(pick(r,spec.dates));
  const description=String(pick(r,['description','details','memo','name','merchant','transactiondescription'])||'').slice(0,250);
  const payoutId=String(pick(r,['payoutid','payout_id','id'])||'').slice(0,100);
  const rawRefund=type==='shopify'?pick(r,['refundedamount','refunded_amount']):null;
  const refund=rawRefund===null?0:amount(rawRefund);
  entries.push({date,day,amount:value,description,payoutId,...(type==='shopify'?{refundedAmount:Number.isFinite(refund)?refund:0}:{})});
 }
 if(parsed.rows.length&&!entries.length)throw new Error('No valid transactions found in '+type+' CSV.');
 return {entries,rejected,skipped};
}
// Conservative payout matching, not a proof of full bank reconciliation.
// A bank row must explicitly mention Shopify, have the exact net amount,
// and have a transaction date within 7 days of the payout date.
// Any ambiguous multiple candidates remain unresolved.
function reconcilePayouts(payouts,bank){
 if(!Array.isArray(payouts)||!Array.isArray(bank))throw new Error('Invalid reconciliation inputs');
 const candidates=[],ambiguous=[],unmatched=[],outsideCoverage=[];
 const used=new Set();
 const dayNumber=d=>d?Date.parse(d+'T00:00:00Z')/86400000:NaN;
 const bankRows=bank.map((r,i)=>({...r,index:i})).filter(r=>r.amount>0&&r.day&&/shopify/i.test(r.description||''));
 const coveredMonths=new Set(bank.map(r=>r.day?.slice(0,7)).filter(Boolean));
 const coveredDates=bank.map(r=>r.day).filter(Boolean).sort();
 const firstBankDate=coveredDates[0]||null,lastBankDate=coveredDates.at(-1)||null;

 for(const [pindex,p] of payouts.entries()){
  if(!p.day||!Number.isFinite(p.amount)||p.amount<=0){unmatched.push({payoutIndex:pindex,reason:'Missing valid positive amount or payout date'});continue;}
  // Records before the earliest bank transaction or after the latest one
  // cannot be called missing: we have no corresponding bank coverage.
  if(firstBankDate&&(dayNumber(p.day)<dayNumber(firstBankDate)-7||dayNumber(p.day)>dayNumber(lastBankDate)+7)){
   outsideCoverage.push({payoutIndex:pindex,reason:'Payout date is outside imported bank transaction coverage'});continue;
  }

  const possible=bankRows.filter(b=>Math.abs(dayNumber(b.day)-dayNumber(p.day))<=7&&Math.abs(Math.round(b.amount*100)-Math.round(p.amount*100))===0);
  if(possible.length!==1){(possible.length>1?ambiguous:unmatched).push({payoutIndex:pindex,reason:possible.length?'Multiple matching bank deposits':'No unique Shopify-labeled bank deposit'});continue;}
  candidates.push({payoutIndex:pindex,bankIndex:possible[0].index,amount:p.amount});
 }
 const bankCounts=new Map();
 for(const c of candidates)bankCounts.set(c.bankIndex,(bankCounts.get(c.bankIndex)||0)+1);
 const matched=[];
 for(const c of candidates){
  if(bankCounts.get(c.bankIndex)>1){ambiguous.push({payoutIndex:c.payoutIndex,reason:'Bank deposit could match multiple payouts'});continue;}
  used.add(c.bankIndex);matched.push(c);
 }
 const unmatchedBank=bankRows.filter(b=>!used.has(b.index)).map(b=>({bankIndex:b.index,amount:b.amount}));
 return {matched,ambiguous,unmatched,outsideCoverage,unmatchedBank,
  matchedAmount:matched.reduce((n,x)=>n+x.amount,0),
  payoutAmount:payouts.reduce((n,x)=>n+(Number.isFinite(x.amount)?x.amount:0),0)};
}
function monthsFor(sources){
 const dates=Object.values(sources).flat().map(x=>x.date).sort();
 const base=dates.at(-1)||new Date().toISOString().slice(0,7);
 const [y,m]=base.split('-').map(Number);
 return Array.from({length:6},(_,i)=>{const d=new Date(Date.UTC(y,m-6+i,1));return d.getUTCFullYear()+'-'+String(d.getUTCMonth()+1).padStart(2,'0');});
}
// Each dataset owns its reporting window. A newer Shopify order must not
// shift the Mercury chart away from an imported bank statement month.
function monthsForSource(sources,type){
 const rows=(sources[type]||[]).filter(r=>/^\d{4}-\d{2}$/.test(r.date||''));
 return rows.length?monthsFor({[type]:rows}):[];
}
function total(sources,type,ms){
 return (sources[type]||[]).filter(x=>ms.includes(x.date)).reduce((s,x)=>s+x.amount,0);
}
// Bank deposits and withdrawals are cash movements, not revenue/expenses.
// Summing integer cents avoids floating point drift.
function bankCashByMonth(entries,months){
 if(!Array.isArray(entries)||!Array.isArray(months))throw new Error('Expected bank records and month labels.');
 return months.map(month=>{
  const rows=entries.filter(x=>x.date===month&&Number.isFinite(x.amount));
  const depositsCents=rows.filter(x=>x.amount>0).reduce((n,x)=>n+Math.round(x.amount*100),0);
  const withdrawalsCents=rows.filter(x=>x.amount<0).reduce((n,x)=>n+Math.round(x.amount*100),0);
  return {month,available:rows.length>0,transactions:rows.length,deposits:depositsCents/100,withdrawals:withdrawalsCents/100,net:(depositsCents+withdrawalsCents)/100};
 });
}
function forecast({opening,receipts,payments,commitment,due}){
 const fields=[opening,receipts,payments,commitment,due];
 if(fields.some(x=>!Number.isFinite(Number(x))))throw new Error('All forecast inputs must be valid numbers.');
 if(receipts<0||payments<0||commitment<0||!Number.isInteger(due)||due<1||due>13)throw new Error('Invalid cash forecast inputs.');
 let cash=Number(opening),lowest=cash;
 const weeks=Array.from({length:13},(_,idx)=>{
  const w=idx+1,paid=Number(payments)+(w===Number(due)?Number(commitment):0);
  cash+=Number(receipts)-paid;lowest=Math.min(lowest,cash);
  return {week:w,receipts:Number(receipts),payments:paid,closing:cash};
 });
 return {weeks,closing:cash,lowest};
}
return {csvRows,parseSource,amount,month,isoDay,reconcilePayouts,monthsFor,monthsForSource,total,bankCashByMonth,forecast};
});
