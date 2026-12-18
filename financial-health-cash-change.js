/* Comparable, source-first month-over-month bank cash categories.
   Missing statement months are never represented as zero. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;root.CavryonCashChange=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const cents=v=>Math.round(Number(v)*100);
const dollars=v=>Math.round(v)/100;
function previousMonth(month){
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month||''))throw Error('Invalid reporting month');
 const [y,m]=month.split('-').map(Number);
 return new Date(Date.UTC(y,m-2,1)).toISOString().slice(0,7);
}
function compare(current,previous){
 if(!current||!current.available) return {available:false,reason:'No bank transactions available for the selected month.'};
 const expected=previousMonth(current.month);
 if(!previous||!previous.available||previous.month!==expected)
  return {available:false,month:current.month,previousMonth:expected,reason:'The immediately preceding bank month ('+expected+') is missing. Upload it to compare changes without assuming zero.'};
 const previousGroups=[...previous.inbound,...previous.outbound];
 const currentGroups=[...current.inbound,...current.outbound];
 const groups=new Map();
 for(const g of previousGroups)groups.set(g.key,{key:g.key,label:g.label,direction:previous.inbound.includes(g)?'in':'out',previous:g,current:null});
 for(const g of currentGroups){
  const existing=groups.get(g.key);
  if(existing){existing.current=g;existing.label=g.label}
  else groups.set(g.key,{key:g.key,label:g.label,direction:current.inbound.includes(g)?'in':'out',previous:null,current:g});
 }
 const changes=[...groups.values()].map(g=>{
  const oldC=g.previous?cents(g.previous.total):0,newC=g.current?cents(g.current.total):0;
  const deltaC=newC-oldC;
  return {key:g.key,label:g.label,direction:g.direction,previous:dollars(oldC),current:dollars(newC),delta:dollars(deltaC),
   percent:oldC===0?null:Math.round(deltaC/oldC*1000)/10,
   previousRows:g.previous?.rows||[],currentRows:g.current?.rows||[],
   previousCount:g.previous?.count||0,currentCount:g.current?.count||0};
 }).sort((a,b)=>Math.abs(cents(b.delta))-Math.abs(cents(a.delta))||a.label.localeCompare(b.label));
 const netDelta=dollars(cents(current.net)-cents(previous.net));
 return {available:true,month:current.month,previousMonth:expected,netCurrent:current.net,netPrevious:previous.net,netDelta,
  depositsDelta:dollars(cents(current.deposits)-cents(previous.deposits)),
  withdrawalsDelta:dollars(cents(current.withdrawals)-cents(previous.withdrawals)),
  changes,largestChanges:changes.filter(x=>cents(x.delta)!==0).slice(0,5)};
}
return {compare,previousMonth};
});
