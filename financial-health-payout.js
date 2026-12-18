/* Shopify payout CSV normalization. Never infer payout from gross order sales. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;root.CavryonPayout=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const normalize=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');
const dateAliases=['payoutdate','payoutissuedat','payoutprocessedat','issuedat','paidat','settlementdate','depositdate','date'];
const netAliases=['netpayoutamount','payoutnetamount','payoutnet','netamount','netpayout','netdepositamount','netdeposit','nettotal','totalnetamount','net','payoutamount','totalpayout','payouttotal','amountpaid','amountusd','amount'];
const excluded=/gross|sale|order|tax|fee|refund|presentment|currency|balance|adjustment|charge|count|id|totalprice/;
function inspect(text){
 const csv=CavryonFinance.csvRows(text),headers=csv.headers;
 const has=k=>headers.includes(k);
 const date=dateAliases.find(has)||null;
 const isPayoutSummary=has('payoutdate')&&has('total')&&has('charges')&&has('fees')&&has('refunds');
 const amount=isPayoutSummary?'total':(netAliases.find(has)||null);
 const isTransactionLevel=has('transactiondate')||has('order')||(has('type')&&has('fee')&&has('net'));
 const payoutId=['payoutid','payoutidentifier','bankreference'].find(has)||null;
 const status=['payoutstatus','status'].find(has)||null;
 const currency=['currency','payoutcurrency'].find(has)||null;
 return {headers,rows:csv.rows,date,amount,payoutId,status,currency,isTransactionLevel,isPayoutSummary,
  candidates:headers.filter(h=>!excluded.test(h)&&h!==date&&!/date|time|status|type|description/.test(h)),
  needsMapping:!date||!amount};
}
function parse(text,options={}){
 const info=inspect(text);
 const dateKey=normalize(options.dateColumn||info.date),amountKey=normalize(options.amountColumn||info.amount);
 if(!info.headers.includes(dateKey)||!info.headers.includes(amountKey)||dateKey===amountKey)
  throw Error('Unable to identify a payout date and net payout amount. Review the column mapping.');
 if(/gross|totalprice|netsales|sales|fee|refund|tax|presentment/.test(amountKey))
  throw Error('This column is not a reliable net payout amount. Select an actual payout/Net field.');
 if(info.isTransactionLevel&&dateKey==='date'&&info.headers.includes('transactiondate'))
  throw Error('Transaction-level export requires payout date, not transaction date.');
 if(info.isPayoutSummary&&amountKey!=='total')throw Error('This Shopify Payouts export uses Total as the net amount transferred to the bank.');
 const grouped=new Map();let rejected=0,skipped=0,nonpositive=0,rowNumber=0;
 for(const row of info.rows){
  rowNumber++;
  if(info.status){
    const v=normalize(row[info.status]);
    if(v&&['pending','scheduled','intransit','failed','cancelled','canceled','reversed'].includes(v)){skipped++;continue;}
  }
  const day=CavryonFinance.isoDay(row[dateKey]),value=CavryonFinance.amount(row[amountKey]);
  if(!day||!Number.isFinite(value)){rejected++;continue}
  const payoutId=info.payoutId?String(row[info.payoutId]||'').trim():'';
  const currency=info.currency?String(row[info.currency]||'').trim().toUpperCase():'';
  if(currency&&currency!=='USD')throw Error('Non-USD payouts require currency conversion before comparison with a USD bank statement.');
  if(info.isTransactionLevel&&info.payoutId&&!payoutId)throw Error('Some transaction rows lack a payout ID; cannot group them reliably.');
  if(!info.isTransactionLevel&&value<=0){nonpositive++;continue;}
  // A payout-summary export is one row PER payout, even if the date repeats.
  // Group only transaction-level exports; same-date payouts must never be added together.
  const key=info.isTransactionLevel?(payoutId||day)+'|'+(currency||'USD')+(!payoutId?'|'+day:''):'row-'+rowNumber;
  const prior=grouped.get(key);
  if(prior&&prior.day!==day)throw Error('Payout ID has conflicting payout dates.');
  const cents=Math.round(value*100);
  if(prior){prior.cents+=cents;prior.rows++}
  else grouped.set(key,{day,date:day.slice(0,7),cents,rows:1,payoutId,description:'Shopify payout',currency:currency||'USD'});
 }
 const entries=[...grouped.values()].filter(x=>x.cents>0).map(x=>({date:x.date,day:x.day,amount:x.cents/100,payoutId:x.payoutId,description:x.description}));
 if(!entries.length)throw Error('No valid positive payout records found. Check the payout status, date, and net amount columns.');
 return {entries,rejected,skipped,nonpositive,metadata:{dateColumn:dateKey,amountColumn:amountKey,transactionLevel:info.isTransactionLevel,groupedRows:info.rows.length,groupedPayouts:entries.length,grouping:info.isTransactionLevel?(info.payoutId?'payout ID':'payout date (may combine multiple payouts on one day)'):'one row per payout (same-day payouts remain separate)',needsReview:info.isTransactionLevel&&!info.payoutId}};
}
return {inspect,parse};
});
