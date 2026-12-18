/* Cavryon founder pilot measurement.
 Time saved is never claimed without a user-supplied comparable baseline. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;root.CavryonPilot=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
function create(month){if(!/^\d{4}-\d{2}$/.test(month||''))throw Error('Invalid month');return {month,startedAt:null,elapsedMs:0,running:false,baselineMinutes:null,reuseApplied:0,events:[]};}
function start(s,now){if(s.running)return s;if(!Number.isFinite(now)||now<0)throw Error('Invalid time');return {...s,running:true,startedAt:now,events:[...s.events,{type:'start'}]};}
function stop(s,now){if(!s.running)return s;if(!Number.isFinite(now)||now<s.startedAt)throw Error('Invalid stop time');return {...s,elapsedMs:s.elapsedMs+now-s.startedAt,running:false,startedAt:null,events:[...s.events,{type:'stop'}]};}
function recordReuse(s){return {...s,reuseApplied:s.reuseApplied+1,events:[...s.events,{type:'draft-reuse'}]};}
function baseline(s,value){if(value===''||value===null)return {...s,baselineMinutes:null};const n=Number(value);if(!Number.isFinite(n)||n<=0||n>10000)throw Error('Baseline must be a positive number of minutes');return {...s,baselineMinutes:n};}
function metrics(s,now,reviewed=0,casesClosed=0){
 const elapsed=Math.max(0,s.elapsedMs+(s.running&&Number.isFinite(now)?Math.max(0,now-s.startedAt):0));
 const minutes=elapsed/60000;
 const comparable=!s.running&&elapsed>0&&s.baselineMinutes!==null;
 return {month:s.month,elapsedMinutes:Math.round(minutes*100)/100,baselineMinutes:s.baselineMinutes,
  measuredSavingsMinutes:comparable?Math.round((s.baselineMinutes-minutes)*100)/100:null,
  reuseApplied:s.reuseApplied,reviewed,casesClosed,comparisonValid:comparable};
}
function exportCSV(reports){const cols=['month','timer_finished','review_minutes','comparison_baseline_minutes','difference_minutes','draft_reuse_count','transactions_reviewed','investigations_closed'];const q=x=>'"'+String(x??'').replace(/"/g,'""')+'"';return [cols.map(q).join(','),...reports.map(r=>[r.month,r.comparisonValid?'yes':'no',r.elapsedMinutes,r.baselineMinutes,r.measuredSavingsMinutes,r.reuseApplied,r.reviewed,r.casesClosed].map(q).join(','))].join('\r\n');}
return {create,start,stop,recordReuse,baseline,metrics,exportCSV};
});