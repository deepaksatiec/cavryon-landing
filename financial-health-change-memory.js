/* User-authored explanatory notes for bank cash category changes.
   Local, advisory memory only. No automatic approvals or accounting entries. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;root.CavryonChangeMemory=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const MAX=250;
const monthOk=x=>/^\d{4}-(0[1-9]|1[0-2])$/.test(x||'');
const categoryOk=x=>typeof x==='string'&&x.length>0&&x.length<=160&&!/[<>]/.test(x);
function validate(input){
 if(!Array.isArray(input)||input.length>MAX)throw Error('Invalid category decision history');
 const seen=new Set();
 return input.map(x=>{
  if(!x||!monthOk(x.month)||!categoryOk(x.key)||!['in','out'].includes(x.direction)||
   typeof x.note!=='string'||!x.note.trim()||x.note.length>600||
   typeof x.owner!=='string'||x.owner.length>100||
   typeof x.at!=='string'||x.at.length>50)throw Error('Invalid saved category note');
  const id=x.month+'|'+x.direction+'|'+x.key;
  if(seen.has(id))throw Error('Duplicate category decision history');seen.add(id);
  return {month:x.month,key:x.key,direction:x.direction,label:String(x.label||x.key).slice(0,160),
   owner:x.owner.trim(),note:x.note.trim(),at:x.at};
 });
}
function save(items,item,now=''){
 const old=validate(items||[]);
 if(!monthOk(item?.month)||!categoryOk(item.key)||!['in','out'].includes(item.direction))throw Error('Invalid cash category');
 const note=String(item.note||'').trim(),owner=String(item.owner||'').trim();
 if(!owner||owner.length>100)throw Error('Enter who reviewed the change (up to 100 characters)');
 if(note.length<10||note.length>600)throw Error('Enter a meaningful explanation (10–600 characters)');
 const next={month:item.month,key:item.key,direction:item.direction,label:String(item.label||item.key).slice(0,160),
  owner,note,at:String(now||new Date().toISOString())};
 return validate([...old.filter(x=>!(x.month===next.month&&x.key===next.key&&x.direction===next.direction)),next]);
}
function prior(items,month,key,direction){
 return validate(items||[]).filter(x=>x.key===key&&x.direction===direction&&x.month<month).sort((a,b)=>b.month.localeCompare(a.month)||b.at.localeCompare(a.at))[0]||null;
}
function current(items,month,key,direction){
 return validate(items||[]).find(x=>x.month===month&&x.key===key&&x.direction===direction)||null;
}
return {validate,save,prior,current};
});
