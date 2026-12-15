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
 meta:{dates:['datestart','date_start','day','date'],amount:['spend','amountspent','amount_spent']}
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
function parseSource(type,text){
 const spec=aliases[type];if(!spec)throw new Error('Unsupported file type.');
 const parsed=csvRows(text);
 const has=(names)=>names.some(n=>parsed.headers.includes(norm(n)));
 if(!has(spec.dates))throw new Error('Missing date column for '+type+'.');
 if(!has(spec.amount)&&!(type==='bank'&&has(spec.credit)&&has(spec.debit))){
  throw new Error('Missing amount column for '+type+'.');
 }
 const entries=[];let rejected=0;
 for(const r of parsed.rows){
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
  entries.push({date,amount:value});
 }
 if(parsed.rows.length&&!entries.length)throw new Error('No valid transactions found in '+type+' CSV.');
 return {entries,rejected};
}
function monthsFor(sources){
 const dates=Object.values(sources).flat().map(x=>x.date).sort();
 const base=dates.at(-1)||new Date().toISOString().slice(0,7);
 const [y,m]=base.split('-').map(Number);
 return Array.from({length:6},(_,i)=>{const d=new Date(Date.UTC(y,m-6+i,1));return d.getUTCFullYear()+'-'+String(d.getUTCMonth()+1).padStart(2,'0');});
}
function total(sources,type,ms){
 return (sources[type]||[]).filter(x=>ms.includes(x.date)).reduce((s,x)=>s+x.amount,0);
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
return {csvRows,parseSource,amount,month,monthsFor,total,forecast};
});
