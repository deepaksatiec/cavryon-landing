/* Session-only investigation state for founder financial review.
  No automatic financial posting or accounting sign-off. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;root.CavryonInvestigations=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const allowed=new Set(['open','in-review','closed']);
function key(month,category){if(!/^\d{4}-\d{2}$/.test(month)||!['marketing','supplier'].includes(category))throw Error('Invalid case identity');return month+'|'+category}
function initial(month,category){return {id:key(month,category),month,category,status:'open',owner:'',resolution:'',history:[]}}
function edit(current,patch){
 if(!current||!allowed.has(current.status))throw Error('Invalid investigation');
 return {...current,owner:String(patch.owner??current.owner).slice(0,100),resolution:String(patch.resolution??current.resolution).slice(0,500)};
}
function transition(current,target,checks={},now=''){
 if(!allowed.has(target))throw Error('Unsupported investigation status');
 const issues=[];
 if(target==='closed'){
  if(!String(current.owner||'').trim())issues.push('Assign an owner');
  if(!String(current.resolution||'').trim())issues.push('Record the resolution decision and evidence');
  if(!checks.total||checks.reviewed!==checks.total)issues.push('Review and classify every source transaction');
 }
 if(issues.length)return {caseData:current,issues};
 if(current.status===target)return {caseData:current,issues:[]};
 const entry={from:current.status,to:target,owner:current.owner,decision:current.resolution,
  reviewed:checks.reviewed||0,total:checks.total||0,at:String(now)};
 return {caseData:{...current,status:target,history:[...current.history,entry]},issues:[]};
}
function exportCSV(cases){
 const quote=x=>'"'+String(x??'').replace(/"/g,'""')+'"';
 const cols=['case_id','month','category','status','owner','resolution','transition_date','from','to','reviewed_count','source_count'];
 const rows=[];
 for(const c of cases){
  if(!c.history.length)rows.push([c.id,c.month,c.category,c.status,c.owner,c.resolution,'','','','','']);
  else for(const h of c.history)rows.push([c.id,c.month,c.category,c.status,c.owner,c.resolution,h.at,h.from,h.to,h.reviewed,h.total]);
 }
 return [cols.map(quote).join(','),...rows.map(x=>x.map(quote).join(','))].join('\r\n');
}
return {key,initial,edit,transition,exportCSV};
});