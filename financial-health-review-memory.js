/* Portable, user-managed review snapshot; no server storage.
   Imported decisions are suggestions only: no auto-approval or bank edits. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;root.CavryonReviewMemory=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
function requireChangeMemory(){if(typeof require==='function')return require('./financial-health-change-memory.js');throw Error('Change memory model unavailable')}
const classifications=new Set(['Unclassified','Advertising charge — confirm invoice','Inventory / supplier — confirm invoice','Transfer / owner funding','Bank fee','Operating expense — confirm invoice','Other / needs investigation']);
function normalizeMerchant(desc){
 const s=String(desc||'').toUpperCase().replace(/\d{4,}/g,' ').replace(/[•*]+/g,' ').replace(/\s+/g,' ').trim();
 if(/\b(?:FACEBOOK|META)\b/.test(s))return 'FACEBOOK / META (bank description)';
 if(/\b(?:INTL\s*WIRE|INTERNATIONAL WIRE|WIRE PAYMENT)\b/.test(s))return 'WIRE PAYMENT (bank description)';
 return s.replace(/[^A-Z ]/g,'').trim().slice(0,80);
}
function cents(n){return Math.round(Number(n)*100)}
function fingerprint(row){return [row.month,row.date,cents(row.amount),normalizeMerchant(row.description),String(row.description||'').trim().toUpperCase().slice(0,100)].join('|')}
function pack({cases=[],decisions=[],rows=[],customCash={assignments:[],rules:[]},changeNotes=[]}){
 const safeChangeNotes=(typeof CavryonChangeMemory!=='undefined'?CavryonChangeMemory:requireChangeMemory()).validate(changeNotes);
 const lookup=new Map(rows.map(x=>[x.id,x]));
 const evidence=[];
 for(const [id,decision] of decisions){
  const row=lookup.get(id);
  if(!row||!classifications.has(decision?.classification))continue;
  evidence.push({fingerprint:fingerprint(row),month:row.month,category:row.id.match(/^\d{4}-\d{2}-(marketing|supplier)-/)?.[1],
    merchant:normalizeMerchant(row.description),classification:decision.classification,
    note:String(decision.note||'').slice(0,240),reviewed:Boolean(decision.reviewed)});
 }
 const sanitizedCases=cases.filter(c=>c&&/^\d{4}-\d{2}$/.test(c.month)&&['marketing','supplier'].includes(c.category))
 .map(c=>({month:c.month,category:c.category,owner:String(c.owner||'').slice(0,100),resolution:String(c.resolution||'').slice(0,500),
   priorStatus:c.status,priorHistory:(c.history||[]).slice(-30).map(h=>({from:String(h.from||''),to:String(h.to||''),at:String(h.at||''),decision:String(h.decision||'').slice(0,500)}))}));
 return JSON.stringify({format:'cavryon-review-memory',version:1,exportedAt:new Date().toISOString(),cases:sanitizedCases,evidence,customCash,changeNotes:safeChangeNotes},null,2);
}
function unpack(text){
 if(typeof text!=='string'||text.length>2_000_000)throw Error('Invalid or excessively large review backup');
 let data;try{data=JSON.parse(text)}catch{throw Error('Not a valid JSON review backup')}
 if(data?.format!=='cavryon-review-memory'||data.version!==1||!Array.isArray(data.cases)||!Array.isArray(data.evidence))throw Error('Unsupported review backup format');
 if(data.cases.length>300||data.evidence.length>3000)throw Error('Too many review records');
 const evidence=[];
 for(const x of data.evidence){
  if(!x||typeof x.fingerprint!=='string'||x.fingerprint.length>500||!classifications.has(x.classification)||!/^\d{4}-\d{2}$/.test(x.month)||!['marketing','supplier'].includes(x.category))throw Error('Invalid saved evidence record');
  evidence.push({fingerprint:x.fingerprint,month:x.month,category:x.category,merchant:normalizeMerchant(x.merchant),classification:x.classification,note:String(x.note||'').slice(0,240),reviewed:false});
 }
 const cases=[];
 for(const c of data.cases){
  if(!c||!/^\d{4}-\d{2}$/.test(c.month)||!['marketing','supplier'].includes(c.category))throw Error('Invalid saved case');
  cases.push({month:c.month,category:c.category,owner:String(c.owner||'').slice(0,100),resolution:String(c.resolution||'').slice(0,500),priorStatus:String(c.priorStatus||''),priorHistory:Array.isArray(c.priorHistory)?c.priorHistory.slice(-30):[]});
 }
 return {evidence,cases,customCash:data.customCash??{assignments:[],rules:[]},changeNotes:(typeof CavryonChangeMemory!=='undefined'?CavryonChangeMemory:requireChangeMemory()).validate(data.changeNotes??[])};
}
function candidates(row,prior){
 const merchant=normalizeMerchant(row.description);
 return (prior||[]).filter(x=>x.classification!=='Unclassified'&&x.category===row.id.match(/^\d{4}-\d{2}-(marketing|supplier)-/)?.[1]&&(x.fingerprint===fingerprint(row)||(merchant==='FACEBOOK / META (bank description)'&&x.merchant===merchant&&x.month<row.month)))
 .sort((a,b)=>b.month.localeCompare(a.month));
}
return {pack,unpack,fingerprint,normalizeMerchant,candidates};
});