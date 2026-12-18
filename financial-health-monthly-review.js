/* Cavryon founder's month-end review. Source-first, not an accounting P&L.
 Outputs only observations supported by imported statements and user inputs. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;root.CavryonMonthlyReview=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const cents=n=>Math.round(Number(n)*100);
const asMoney=n=>Math.round(n)/100;
// Extract the exact source rows behind descriptive bank findings.
const evidenceRules={
 marketing:{label:'Facebook/Meta-labeled charges',regex:/\b(?:facebook|meta)\b/i,suggested:'Advertising charge — confirm invoice'},
 supplier:{label:'Wire-like transfers',regex:/\b(?:intl\.?\s*wire|wire payment|international wire)\b/i,suggested:'Supplier/inventory — confirm invoice'}
};
function evidence(input){
 const month=input.month;
 const bank=input.bank||[];
 const result={};
 for(const [key,rule] of Object.entries(evidenceRules)){
  const occurrences=new Map();
  const transactions=bank.map((row,index)=>({...row,index})).filter(row=>
    row.date===month&&Number.isFinite(row.amount)&&row.amount<0&&rule.regex.test(row.description||''))
    .map(row=>{
      const identity=[row.day||row.date,Math.round(row.amount*100),String(row.description||''),Number.isFinite(row.page)?row.page:''].join('|');
      const ordinal=occurrences.get(identity)||0;
      occurrences.set(identity,ordinal+1);
      // Stable across adding or removing *other* bank months; never use array index as identity.
      const id=month+'-'+key+'-'+encodeURIComponent(identity)+'-'+ordinal;
      return {id,month,date:row.day||row.date,amount:row.amount,
        description:String(row.description||''),page:Number.isFinite(row.page)?row.page:null,
        source:row.source||'bank-import',sourceIndex:row.index,suggested:rule.suggested};
    });
  result[key]={label:rule.label,rows:transactions,count:transactions.length,
    total:asMoney(transactions.reduce((n,x)=>n-cents(x.amount),0))};
 }
 return result;
}
function build(input){
 const month=input.month;
 if(!/^\d{4}-\d{2}$/.test(month||''))throw Error('Select a valid reporting month');
 const bank=(input.bank||[]).filter(x=>x.date===month&&Number.isFinite(x.amount));
 const shopify=(input.shopify||[]).filter(x=>x.date===month&&Number.isFinite(x.amount));
 const meta=(input.meta||[]).filter(x=>x.date===month&&Number.isFinite(x.amount));
 const payouts=(input.payouts||[]).filter(x=>x.date===month&&Number.isFinite(x.amount));
 const verified=(input.statements||[]).find(x=>x.month===month&&x.verified);
 const sum=items=>asMoney(items.reduce((v,x)=>v+cents(x.amount),0));
 const deposits=sum(bank.filter(x=>x.amount>0)),withdrawals=sum(bank.filter(x=>x.amount<0));
 const net=asMoney(cents(deposits)+cents(withdrawals)),orderTotal=sum(shopify);
 const refundTotal=asMoney(shopify.reduce((n,x)=>n+cents(x.refundedAmount||0),0));
 const findingsEvidence=evidence(input);
 const facebook=findingsEvidence.marketing.rows,facebookAmount=findingsEvidence.marketing.total;
 const wires=findingsEvidence.supplier.rows,wireAmount=findingsEvidence.supplier.total;
 const items=(input.reconciliation||[]).filter(x=>x.month===month&&x.status!=='bank-only');
 const matched=items.filter(x=>x.status==='matched');
 const unresolved=items.filter(x=>x.status!=='matched');
 const bankOnly=(input.reconciliation||[]).filter(x=>x.month===month&&x.status==='bank-only');
 const findings=[];
 if(!bank.length)findings.push({key:'bank',status:'missing',title:'Import this month’s bank statement',detail:'Cash flow cannot be established without a source statement.',action:'Upload the Mercury PDF and confirm reconciliation.'});
 else if(!verified)findings.push({key:'bank',status:'review',title:'Verify imported bank cash movement',detail:'Bank transactions are present, but there is no verified statement for this month.',action:'Compare transaction totals with opening, deposits, withdrawals and closing balance.'});
 else findings.push({key:'bank',status:'verified',title:'Bank statement verified',detail:bank.length+' bank transactions reconciled within the '+month+' Mercury statement.',action:'Retain the original statement as evidence.'});
 if(!payouts.length||!bank.length)findings.push({key:'payouts',status:'missing',title:'Complete the Shopify-to-bank comparison',detail:'Both payout records and bank transactions are needed for transaction-level reconciliation.',action:'Upload the Shopify payout export and Mercury bank statement for the selected month.'});
 else if(unresolved.length||bankOnly.length)findings.push({key:'payouts',status:'review',title:'Investigate payout exceptions',detail:matched.length+' matches; '+unresolved.length+' payout exceptions and '+bankOnly.length+' Shopify-labeled bank deposits without a match.',action:'Open the reconciliation workbench, select '+month+', and review each exception.'});
 else findings.push({key:'payouts',status:'matched',title:'Payout comparison has no open exceptions',detail:matched.length+' payout-to-bank candidate matches. This is not a full accounting reconciliation.',action:'Review the detailed matches and export the evidence.'});
 if(facebook.length)findings.push({key:'marketing',status:'review',title:'Review Facebook-labeled bank charges',detail:facebook.length+' bank debit(s), '+facebookAmount.toFixed(2)+' USD, identified by description; not independently verified as Meta Ads Manager spend.',action:'Compare bank charges with Meta billing invoices and classify any processing fees separately.'});
 else if(!meta.length)findings.push({key:'marketing',status:'missing',title:'Advertising spend not yet verified',detail:'No Meta export is available for this month.',action:'Upload the actual Meta spend CSV before comparing advertising cost with sales.'});
 if(wires.length)findings.push({key:'supplier',status:'review',title:'Classify international wire payments',detail:wires.length+' wire-like bank debit(s), '+wireAmount.toFixed(2)+' USD; these may be inventory, fees or other cash transfers.',action:'Attach supplier invoices and identify inventory versus operating costs.'});
 findings.push({key:'obligations',status:'action',title:'Confirm upcoming cash commitments',detail:'Historical bank data does not establish unpaid supplier invoices or bills coming due.',action:'Enter upcoming obligations in the 13-week cash planning section.'});
 return {month,bank:{available:bank.length>0,verified:Boolean(verified),transactions:bank.length,deposits,withdrawals,net,opening:verified?.summary?.opening??null,closing:verified?.summary?.closing??null},
 shopify:{available:shopify.length>0,orderTotal,refundTotal,records:shopify.length},
 meta:{available:meta.length>0,spend:sum(meta)},payouts:{available:payouts.length>0,matched:matched.length,unresolved:unresolved.length,bankOnly:bankOnly.length,matchedAmount:sum(matched.map(x=>({amount:x.payoutAmount})))},
 findings,evidence:findingsEvidence,sourceLabels:{bank:verified?'Mercury statement verified':bank.length?'Bank transactions — not verified':'Not uploaded',shopify:shopify.length?'Shopify orders export':'Not uploaded',meta:meta.length?'Meta export':'Not uploaded'}};
}
function csv(report){
 const pairs=[['month',report.month],['bank_verification',report.sourceLabels.bank],['bank_deposits_usd',report.bank.available?report.bank.deposits:''],['bank_withdrawals_usd',report.bank.available?report.bank.withdrawals:''],['bank_net_usd',report.bank.available?report.bank.net:''],['bank_closing_usd',report.bank.verified?report.bank.closing:''],['shopify_order_total_usd',report.shopify.available?report.shopify.orderTotal:''],['recorded_refunds_usd',report.shopify.available?report.shopify.refundTotal:''],['meta_spend_usd',report.meta.available?report.meta.spend:'']];
 for(const f of report.findings)pairs.push(['finding_'+f.key,f.status+' | '+f.title+' | '+f.detail+' | Next: '+f.action]);
 const quote=x=>'"'+String(x??'').replace(/"/g,'""')+'"';
 return 'field,value\r\n'+pairs.map(([k,v])=>quote(k)+','+quote(v)).join('\r\n');
}
return {build,csv,evidence};
});
