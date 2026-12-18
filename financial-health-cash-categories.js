/* Cash movement grouped by bank description: cash, not recognized revenue or expenses.
 All sums are derived from imported source rows; never infer an accounting P&L. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;root.CavryonCashCategories=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const labels={
 'shopify':'Shopify-labeled deposits','bofa-in':'Bank of America transfers in','other-in':'Other / unclassified deposits',
 'meta':'Facebook / Meta-labeled debits','wire':'Wire-like payments (review)','bofa-out':'Bank of America transfers out','fees':'Bank / wire fees (review)','other-out':'Other / unclassified withdrawals'
};
const inbound=['shopify','bofa-in','other-in'],outbound=['meta','wire','bofa-out','fees','other-out'];
const cents=x=>Math.round(Number(x)*100);
function classify(row){
 const t=String(row.description||'').toLowerCase();
 const amt=Number(row.amount);
 if(!Number.isFinite(amt)||amt===0)return null;
 const bofa=/\b(?:bofa|bank\s+of\s+america|bof\s*a)\b/i.test(t);
 if(amt>0){
  if(/\bshopify\b/i.test(t))return 'shopify';
  if(bofa)return 'bofa-in';
  return 'other-in';
 }
 if(/\b(?:facebook|meta(?:\s*platforms)?)\b/i.test(t))return 'meta';
 // Fee descriptions must be considered before general wire classification.
 if(/\b(?:wire|bank|service|monthly|transfer)\b[\s\S]{0,26}\bfee\b|\bfee\b[\s\S]{0,26}\b(?:wire|bank|service|transfer)\b/i.test(t))return 'fees';
 if(bofa)return 'bofa-out';
 if(/\b(?:intl\.?\s*wire|international\s+wire|wire\s+payment|wire\s+transfer|outgoing\s+wire)\b/i.test(t))return 'wire';
 return 'other-out';
}
function monthData(bank,month,customState=null){
 if(!/^\d{4}-\d{2}$/.test(month||''))throw Error('Invalid month');
 const groups={};for(const key of [...inbound,...outbound])groups[key]={key,label:labels[key],total:0,count:0,rows:[]};
 const seen=new Map(),extraIn=[],extraOut=[];
 let deposits=0,withdrawals=0,observed=0;
 (bank||[]).forEach((r,index)=>{
  if(r.date!==month||!Number.isFinite(r.amount))return;
  let bucket=classify(r);if(!bucket)return;
  const signature=[r.date,r.day||r.date,cents(r.amount),String(r.description||'').trim().replace(/\s+/g,' ').toLowerCase()].join('|');
  const ordinal=seen.get(signature)||0;seen.set(signature,ordinal+1);
  let origin='description';
  if(customState&&(bucket==='other-in'||bucket==='other-out')){
   const match=(typeof CavryonCustomCash!=='undefined'?CavryonCustomCash:null)?.resolve(customState,r,ordinal);
   if(match){
    const key='custom-'+(r.amount>0?'in':'out')+'::'+match.label;
    if(!groups[key]){
     groups[key]={key,label:match.label+' (custom)',total:0,count:0,rows:[]};
     (r.amount>0?extraIn:extraOut).push(key);
    }
    bucket=key;origin=match.origin;
   }
  }
  const value=cents(r.amount);observed++;
  if(value>0)deposits+=value;else withdrawals+=value;
  const item=groups[bucket];item.total+=Math.abs(value);item.count++;
  item.rows.push({day:String(r.day||r.date),description:String(r.description||''),amount:r.amount,
   page:Number.isFinite(r.page)?r.page:null,source:String(r.source||'bank-import'),index,ordinal,
   classificationOrigin:origin});
 });
 const asDollars=n=>Math.round(n)/100;
 for(const g of Object.values(groups))g.total=asDollars(g.total);
 const allIn=[...inbound,...extraIn],allOut=[...outbound,...extraOut];
 const inTotal=allIn.reduce((n,k)=>n+cents(groups[k].total),0);
 const outTotal=allOut.reduce((n,k)=>n+cents(groups[k].total),0);
 if(inTotal!==deposits||outTotal!==-withdrawals)throw Error('Cash categories do not reconcile with source bank totals');
 return {month,available:observed>0,rows:observed,deposits:asDollars(deposits),withdrawals:asDollars(withdrawals),
 net:asDollars(deposits+withdrawals),inbound:allIn.map(k=>groups[k]),outbound:allOut.map(k=>groups[k])};
}
function csv(month){
 const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
 const rows=[['month','direction','category','category_key','classification_origin','date','description','amount_usd','bank_source','page','bank_row_index','duplicate_ordinal']];
 for(const [direction,groups] of [['deposit',month.inbound],['withdrawal',month.outbound]])
  for(const cat of groups)for(const r of cat.rows)rows.push([month.month,direction,cat.label,cat.key,r.classificationOrigin||'description',r.day,r.description,r.amount,r.source,r.page??'',r.index??'',r.ordinal??'']);
 return rows.map(row=>row.map(q).join(',')).join('\r\n');
}
return {classify,monthData,csv,labels,inbound,outbound};
});