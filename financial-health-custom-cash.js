/* User-directed, browser-local cash classification.
   Labels describe bank cash movement, NOT accounting revenue/expenses. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;root.CavryonCustomCash=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const MAX_ITEMS=1000,MAX_RULES=200;
const normalize=s=>String(s||'').trim().replace(/\s+/g,' ').toLowerCase();
const validLabel=s=>typeof s==='string'&&s.trim().length>=2&&s.trim().length<=60&&!/[<>]/.test(s);
const direction=r=>Number(r.amount)>0?'in':Number(r.amount)<0?'out':'';
function identity(r,ordinal=0){
 return [r.date,r.day||r.date,Math.round(Number(r.amount)*100),normalize(r.description),ordinal].join('|');
}
function ruleKey(row){return direction(row)+'|'+normalize(row.description)}
function validAssignment(x){return x&&typeof x.id==='string'&&x.id.length<450&&validLabel(x.label)&&['in','out'].includes(x.direction)}
function validateState(value){
 const input=value&&typeof value==='object'?value:{};
 if(!Array.isArray(input.assignments||[])||!Array.isArray(input.rules||[]))throw Error('Invalid saved custom classification format');
 if((input.assignments||[]).length>MAX_ITEMS||(input.rules||[]).length>MAX_RULES)throw Error('Too many custom classifications');
 const assignments=[];
 for(const a of input.assignments||[]){
  if(!validAssignment(a))throw Error('Invalid custom transaction assignment');
  assignments.push({id:a.id,label:a.label.trim(),direction:a.direction});
 }
 const rules=[];
 for(const r of input.rules||[]){
  if(!r||typeof r.key!=='string'||r.key.length>300||!/^(in|out)\|.+/.test(r.key)||!validLabel(r.label))throw Error('Invalid remembered cash category rule');
  rules.push({key:r.key,label:r.label.trim()});
 }
 return {assignments,rules};
}
function assign(state,row,ordinal,label,remember=false){
 if(!validLabel(label))throw Error('Enter a category name (2–60 characters)');
 if(!['in','out'].includes(direction(row)))throw Error('Only nonzero bank transactions can be categorized');
 const base=validateState(state),id=identity(row,ordinal),dir=direction(row);
 const assignments=base.assignments.filter(x=>x.id!==id);
 assignments.push({id,label:label.trim(),direction:dir});
 const rules=base.rules.filter(x=>x.key!==ruleKey(row));
 if(remember){
  if(normalize(row.description).length<4)throw Error('Bank description is too vague to remember for future months');
  rules.push({key:ruleKey(row),label:label.trim()});
 }else{
  const existing=base.rules.find(x=>x.key===ruleKey(row));
  if(existing)rules.push(existing);
 }
 return validateState({assignments,rules});
}
function forget(state,row,ordinal,removeRule=false){
 const base=validateState(state);
 return {assignments:base.assignments.filter(x=>x.id!==identity(row,ordinal)),
 rules:removeRule?base.rules.filter(x=>x.key!==ruleKey(row)):base.rules};
}
function resolve(state,row,ordinal){
 const base=validateState(state),dir=direction(row);
 const one=base.assignments.find(x=>x.id===identity(row,ordinal)&&x.direction===dir);
 if(one)return {label:one.label,origin:'manual'};
 const rule=base.rules.find(x=>x.key===ruleKey(row));
 return rule?{label:rule.label,origin:'remembered'}:null;
}
return {identity,ruleKey,normalize,validateState,assign,forget,resolve,validLabel};
});