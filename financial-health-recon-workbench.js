/* Pure presentation model for source-to-bank payout investigations.
 No automatic write-offs, approvals, or financial posting. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;root.CavryonReconWorkbench=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const cents=n=>Math.round(Number(n)*100);
const dayNumber=day=>day?Date.parse(day+'T00:00:00Z')/86400000:NaN;
function create(payouts,bank,result){
 if(!Array.isArray(payouts)||!Array.isArray(bank)||!result)throw Error('Payouts, bank records and reconciliation result required');
 const matching=new Map(result.matched.map(x=>[x.payoutIndex,x]));
 const ambiguous=new Map(result.ambiguous.map(x=>[x.payoutIndex,x]));
 const uncovered=new Map(result.outsideCoverage.map(x=>[x.payoutIndex,x]));
 const unmatched=new Map(result.unmatched.map(x=>[x.payoutIndex,x]));
 const eligibleBank=bank.map((b,index)=>({...b,index})).filter(b=>b.amount>0&&b.day&&/shopify/i.test(b.description||''));
 const records=payouts.map((p,index)=>{
  const match=matching.get(index),bankRow=match?bank[match.bankIndex]:null;
  let status='matched',reason='Exact amount; one-to-one bank deposit within seven days';
  let suggested=null;
  if(!match){
   if(uncovered.has(index)){status='coverage';reason='Payout outside available bank date coverage';}
   else if(ambiguous.has(index)){status='ambiguous';reason=ambiguous.get(index).reason;}
   else{
    status='unmatched';
    const nearby=eligibleBank.filter(b=>Number.isFinite(dayNumber(p.day))&&Math.abs(dayNumber(b.day)-dayNumber(p.day))<=7);
    const sameAmount=eligibleBank.filter(b=>cents(b.amount)===cents(p.amount));
    if(sameAmount.length)reason='Same amount found, but bank date is outside the seven-day window or allocated elsewhere';
    else if(nearby.length){reason='Nearby Shopify deposits exist, but amounts differ';suggested=nearby.sort((a,b)=>Math.abs(cents(a.amount)-cents(p.amount))-Math.abs(cents(b.amount)-cents(p.amount)))[0];}
    else reason=unmatched.get(index)?.reason||'No Shopify-labeled bank deposit identified';
   }
  }
  const reference=p.payoutId||'';
  return {index,month:p.day?.slice(0,7)||'',payoutDate:p.day||'',payoutReference:reference,
   payoutAmount:p.amount,bankDate:bankRow?.day||'',bankAmount:bankRow?.amount??null,
   bankDescription:bankRow?.description||'',bankIndex:match?.bankIndex??null,
   difference:bankRow?Math.round((bankRow.amount-p.amount)*100)/100:null,
   days:bankRow?dayNumber(bankRow.day)-dayNumber(p.day):null,
   status,reason,proposedBankDate:suggested?.day||'',proposedBankAmount:suggested?.amount??null,
   action:status==='matched'?'No action; retain evidence':status==='coverage'?'Upload corresponding bank statement':status==='ambiguous'?'Review competing deposits': 'Investigate in Shopify and Mercury; do not assume funds missing'};
 });
 const matchedBank=new Set(result.matched.map(m=>m.bankIndex));
 const bankOnly=eligibleBank.filter(x=>!matchedBank.has(x.index)).map(b=>({
  index:'bank-'+b.index,month:b.day.slice(0,7),payoutDate:'',payoutReference:'',
  payoutAmount:null,bankDate:b.day,bankAmount:b.amount,bankDescription:b.description||'',
  bankIndex:b.index,difference:null,days:null,status:'bank-only',
  reason:'Shopify-labeled bank deposit without a matched payout in the supplied export',
  action:'Check Shopify export coverage and payout IDs'
 }));
 return records.concat(bankOnly);
}
function summary(rows){
 const payoutRows=rows.filter(r=>r.status!=='bank-only');
 const matched=payoutRows.filter(r=>r.status==='matched');
 return {matched:matched.length,matchedAmount:matched.reduce((n,r)=>n+cents(r.payoutAmount),0)/100,
  unmatched:payoutRows.filter(r=>r.status==='unmatched').length,
  ambiguous:payoutRows.filter(r=>r.status==='ambiguous').length,
  coverage:payoutRows.filter(r=>r.status==='coverage').length,
  bankOnly:rows.filter(r=>r.status==='bank-only').length};
}
function filter(rows,month='all',status='all'){
 return rows.filter(r=>(month==='all'||r.month===month)&&(status==='all'||r.status===status));
}
function csv(rows){
 const headings=['status','payout_date','payout_reference','payout_amount_usd','mercury_date','mercury_amount_usd','difference_usd','settlement_days','bank_description','reason','next_action'];
 const quote=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
 const data=rows.map(r=>[r.status,r.payoutDate,r.payoutReference,r.payoutAmount,r.bankDate,r.bankAmount,r.difference,r.days,r.bankDescription,r.reason,r.action]);
 return [headings.map(quote).join(','),...data.map(row=>row.map(quote).join(','))].join('\r\n');
}
return {create,summary,filter,csv};
});
