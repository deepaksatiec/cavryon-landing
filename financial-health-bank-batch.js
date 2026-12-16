/* Pure bank statement batch assembly: no data storage or browser APIs. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;root.CavryonBankBatch=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
function validatedStatement(parsed,filename){
 if(!parsed?.validated||!Array.isArray(parsed.transactions)||!parsed.transactions.length)throw new Error('Statement is not reconciled; not imported.');
 const months=[...new Set(parsed.transactions.map(x=>x.date))];
 if(months.length!==1||!/^\d{4}-\d{2}$/.test(months[0]))throw new Error('Statement does not represent one distinct calendar month.');
 const check=parsed.summary;
 if(!Number.isFinite(check.closing))throw new Error('No verified closing balance.');
 return {month:months[0],filename:String(filename||'Mercury PDF'),transactions:parsed.transactions.map(t=>({...t})),summary:{...check},verified:true,asOf:parsed.transactions.at(-1).day,
  stats:{totalRows:parsed.transactions.length,deposits:parsed.actual.deposits,withdrawals:parsed.actual.withdrawals,closing:check.closing,dailyCount:parsed.dailyBalances.length,dailyMatches:parsed.dailyBalances.length}};
}
function merge(current,incoming){
 const map=new Map((current||[]).map(x=>[x.month,x]));
 const added=[],rejected=[];
 for(const statement of incoming||[]){
  if(!statement?.verified||!statement.month){rejected.push({filename:statement?.filename||'Unknown',reason:'Not verified'});continue}
  if(map.has(statement.month)){rejected.push({filename:statement.filename,reason:'Month '+statement.month+' is already loaded. Remove old statement or clear data before replacing.'});continue}
  map.set(statement.month,statement);added.push(statement.month);
 }
 const statements=[...map.values()].sort((a,b)=>a.month.localeCompare(b.month));
 return {statements,added,rejected,transactions:statements.flatMap(x=>x.transactions)};
}
function totals(statements){
 const entries=statements||[];
 const sum=(field)=>Math.round(entries.reduce((n,x)=>n+Math.round(x.stats[field]*100),0))/100;
 const last=entries.length?entries[entries.length-1]:null;
 return {verified:entries.length>0,months:entries.map(x=>x.month),rows:entries.reduce((n,x)=>n+x.stats.totalRows,0),
  deposits:sum('deposits'),withdrawals:sum('withdrawals'),closing:last?.stats.closing??null,asOf:last?.asOf??null,
  dailyCount:entries.reduce((n,x)=>n+x.stats.dailyCount,0),dailyMatches:entries.reduce((n,x)=>n+x.stats.dailyMatches,0)};
}
// Verify balances across consecutive monthly statements separately from each PDF's
// own internal reconciliation. Missing intervening months are reported as gaps.
function continuity(statements){
 const items=[...(statements||[])].sort((a,b)=>a.month.localeCompare(b.month));
 const issues=[],matched=[];
 const nextMonth=m=>{const [year,month]=m.split('-').map(Number);const d=new Date(Date.UTC(year,month,1));return d.toISOString().slice(0,7)};
 for(let i=1;i<items.length;i++){
  const previous=items[i-1],current=items[i];
  if(nextMonth(previous.month)!==current.month){
   issues.push({type:'missing-month',from:previous.month,to:current.month});
   continue;
  }
  const previousClose=Number(previous.summary?.closing),currentOpen=Number(current.summary?.opening);
  if(!Number.isFinite(previousClose)||!Number.isFinite(currentOpen)||Math.round(previousClose*100)!==Math.round(currentOpen*100)){
   issues.push({type:'balance-mismatch',from:previous.month,to:current.month,previousClose,currentOpen});
  }else matched.push({from:previous.month,to:current.month});
 }
 return {matched,issues,passed:items.length>0&&issues.length===0};
}
return {validatedStatement,merge,totals,continuity};
});
