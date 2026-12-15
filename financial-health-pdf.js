/* Extract conservative transaction candidates from text-based bank PDF statements.
   Never import candidates automatically: a user must review every row and confirm. */
(function(root,factory){
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;
 root.CavryonPdf=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
function normalizedDay(v){
 const s=String(v||'').trim(),iso=s.match(/^(\d{4})-(\d{2})-(\d{2})$/),us=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
 if(!iso&&!us)return null;
 const y=+(iso?iso[1]:us[3]),m=+(iso?iso[2]:us[1]),d=+(iso?iso[3]:us[2]);
 const day=new Date(Date.UTC(y,m-1,d));
 if(day.getUTCFullYear()!==y||day.getUTCMonth()!==m-1||day.getUTCDate()!==d)return null;
 return day.toISOString().slice(0,10);
}
function extractBankCandidates(lines){
 if(!Array.isArray(lines))throw Error('Expected statement text lines');
 const out=[];
 for(const item of lines){
  const text=String(typeof item==='string'?item:item.text||'').trim().replace(/\s+/g,' ');
  if(!text||text.length>550)continue;
  const match=text.match(/^(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4})\s+(.{3,}?)\s+((?:-?\$?\s*[\d,]+\.\d{2}|\([\s$\d,.]+\)))(?:\s+(CR|DR|CREDIT|DEBIT))?$/i);
  if(!match)continue;
  const day=normalizedDay(match[1]);if(!day)continue;
  let description=match[2].trim();
  // Many statements end rows with transaction amount AND running balance.
  // A second monetary amount in the description must never become a match.
  if(/(?:[-+]?\\$?\\s*[\\d,]+\\.\\d{2}|\\([\\s$\\d,.]+\\))/.test(description))continue;
  if(/^(opening|closing|beginning|ending|available|current|daily|total)\s+(balance|deposits|withdrawals)/i.test(description))continue;
  let token=match[3].replace(/[$,\s]/g,''),amount=null;
  const isParenthesized=token.startsWith('(')&&token.endsWith(')');
  if(isParenthesized)token='-'+token.slice(1,-1);
  const n=Number(token);
  if(!Number.isFinite(n)||n===0||Math.abs(n)>1e9)continue;
  // Bare unsigned values are ambiguous (may also be statement balance).
  // Only amounts with explicit sign, parentheses, or CR/DR notation are candidates.
  const marker=(match[4]||'').toUpperCase();
  const explicit=marker||match[3].includes('-')||isParenthesized||match[3].includes('+');
  if(explicit)amount=marker?(marker==='CR'||marker==='CREDIT'?Math.abs(n):-Math.abs(n)):n;
  out.push({day,description,amount,sourceLine:text,page:typeof item==='string'?null:(item.page||null)});
 }
 return out;
}
function validateReviewedRows(rows){
 if(!Array.isArray(rows)||!rows.length)throw Error('No transactions selected for import.');
 if(rows.length>500)throw Error('Too many transactions. Import at most 500 rows.');
 return rows.map((r,i)=>{
  const day=normalizedDay(r.day),description=String(r.description||'').trim(),raw=String(r.amount??'').trim();
  if(!day||!description||!/^[-+]?\d+(\.\d{1,2})?$/.test(raw))throw Error('Review date, description, and signed amount in row '+(i+1)+'.');
  const amount=Number(raw);
  if(!Number.isFinite(amount)||amount===0||Math.abs(amount)>1e9)throw Error('Invalid amount in row '+(i+1)+'.');
  return {date:day.slice(0,7),day,amount,description:description.slice(0,250),source:'reviewed-bank-pdf'};
 });
}
return {normalizedDay,extractBankCandidates,validateReviewedRows};
});
