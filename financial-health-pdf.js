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

function statementDate(token, year) {
 const full=normalizedDay(token);
 if(full)return full;
 const simple=String(token||'').trim().match(/^(\d{1,2})[\/.-](\d{1,2})$/);
 if(simple&&Number.isInteger(Number(year))&&Number(year)>=2000&&Number(year)<=2100)
  return normalizedDay(String(simple[1]).padStart(2,'0')+'/'+String(simple[2]).padStart(2,'0')+'/'+year);
 const names={jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12};
 const nameMatch=String(token||'').trim().match(/^([a-z]{3})\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?$/i);
 if(nameMatch){
  const m=names[nameMatch[1].toLowerCase()],y=Number(nameMatch[3]||year);
  if(m&&y>=2000&&y<=2100)return normalizedDay(m+'/'+nameMatch[2]+'/'+y);
 }
 return null;
}
function extractBankCandidates(lines, options={}) {
 if(!Array.isArray(lines))throw Error('Expected statement text lines');
 const out=[],statementYear=options.statementYear;
 for(const item of lines) {
  const text=String(typeof item==='string'?item:item.text||'').trim().replace(/\s+/g,' ');
  if(!text||text.length>550)continue;
  const m=text.match(/^(\d{4}-\d{2}-\d{2}|\d{1,2}[\/.-]\d{1,2}[\/.-]\d{4}|\d{1,2}[\/.-]\d{1,2}|[a-z]{3}\.?\s+\d{1,2}(?:,?\s+\d{4})?)\s+(.+)$/i);
  if(!m)continue;
  const day=statementDate(m[1], statementYear);
  if(!day)continue;
  const body=m[2].trim();
  if(/^(opening|closing|beginning|ending|available|current|daily|total|previous|new)\s+(balance|deposits|withdrawals)/i.test(body))continue;
  if(/^(deposits?|withdrawals?|transfers?)\s+(total|summary)|^page\s+\d+/i.test(body))continue;
  const rx=/\(?[-+]?\$?\s*\d[\d,]*\.\d{2}\)?(?:\s*(?:CR|DR|CREDIT|DEBIT))?/gi;
  const amounts=[...body.matchAll(rx)].filter(v=>/\d/.test(v[0]));
  if(!amounts.length)continue;
  const first=amounts[0];
  let description=body.slice(0,first.index).trim();
  if(description.length<2)description=body.slice(0,120);
  const single=amounts.length===1;
  const raw=single?first[0].trim():'';
  let value=null;
  if(single){
    const marker=(raw.match(/\b(CR|CREDIT|DR|DEBIT)\b/i)||[])[1]?.toUpperCase();
    const cleaned=raw.replace(/\b(CR|CREDIT|DR|DEBIT)\b/ig,'').replace(/[$,\s]/g,'');
    const isParens=cleaned.startsWith('(')&&cleaned.endsWith(')');
    const magnitude=Number(isParens?cleaned.slice(1,-1):cleaned);
    if(Number.isFinite(magnitude)&&magnitude!==0&&Math.abs(magnitude)<=1e9){
      if(marker)value=(marker==='CR'||marker==='CREDIT'?1:-1)*Math.abs(magnitude);
      else if(isParens)value=-Math.abs(magnitude);
      else if(/^[+-]/.test(cleaned))value=magnitude;
    }
  }
  const candidateAmounts=amounts.slice(0,5).map(hit=>{
    const token=hit[0].trim(),marker=(token.match(/\b(CR|CREDIT|DR|DEBIT)\b/i)||[])[1]?.toUpperCase();
    const clean=token.replace(/\b(CR|CREDIT|DR|DEBIT)\b/ig,'').replace(/[$,\s]/g,'');
    const negative=clean.startsWith('(')&&clean.endsWith(')');
    const magnitude=Math.abs(Number(negative?clean.slice(1,-1):clean));
    if(!Number.isFinite(magnitude)||magnitude===0||magnitude>1e9)return null;
    return {label:token,magnitude:Number(magnitude.toFixed(2)),
      sign:marker?(marker==='CR'||marker==='CREDIT'?'in':'out'):(negative||clean.startsWith('-')?'out':clean.startsWith('+')?'in':null)};
  }).filter(Boolean);
  // For statement formats with a signed transaction column: prefer the
  // unique explicitly signed amount, even if a running balance follows.
  // An unsigned standalone amount can be positive when the user explicitly
  // confirms this convention for the uploaded statement.
  const explicit=candidateAmounts.filter(c=>c.sign!==null);
  if(explicit.length===1)value=explicit[0].sign==='out'?-explicit[0].magnitude:explicit[0].magnitude;
  else if(explicit.length>1)value=null;
  else if(candidateAmounts.length===1&&options.unsignedMeansInflow===true)
    value=candidateAmounts[0].magnitude;
  out.push({day,description,amount:value,candidateAmounts,
    sourceLine:text,page:typeof item==='string'?null:(item.page||null),
    warning:value!==null?(amounts.length>1?'Unique signed transaction candidate identified; verify against running balance.':'Signed amount inferred from statement convention; confirm against source.'):(amounts.length>1?'Multiple monetary columns detected; choose transaction amount and sign manually.':'Confirm transaction amount and debit/credit sign.')});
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
return {normalizedDay,statementDate,extractBankCandidates,validateReviewedRows};
});
