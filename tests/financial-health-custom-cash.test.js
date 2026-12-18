const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../financial-health-custom-cash.js');
const row={date:'2026-11',day:'2026-11-08',amount:-45.75,description:'Warehouse service ACH'};
test('exact source assignment and recurring rule remain separate',()=>{
 let s=C.assign({assignments:[],rules:[]},row,0,'Shipping',true);
 assert.equal(s.assignments.length,1);assert.equal(s.rules.length,1);
 assert.deepEqual(C.resolve(s,row,0),{label:'Shipping',origin:'manual'});
 assert.deepEqual(C.resolve(s,{...row,date:'2026-12',day:'2026-12-03',amount:-50},0),{label:'Shipping',origin:'remembered'});
 assert.equal(C.resolve(s,{...row,date:'2026-12',description:'Another service ACH'},0),null);
});
test('custom rules never cross cash direction',()=>{
 const s=C.assign({assignments:[],rules:[]},row,0,'Shipping',true);
 assert.equal(C.resolve(s,{...row,date:'2026-12',day:'2026-12-12',amount:45.75},0),null);
});
test('custom category can be removed and future rule forgotten',()=>{
 let s=C.assign({assignments:[],rules:[]},row,0,'Freight',true);
 s=C.forget(s,row,0,true);
 assert.equal(C.resolve(s,row,0),null);
 assert.equal(C.resolve(s,{...row,date:'2026-12'},0),null);
});
test('invalid names and malformed backup rules are rejected',()=>{
 assert.throws(()=>C.assign({assignments:[],rules:[]},row,0,'x'),/category name/);
 assert.throws(()=>C.validateState({assignments:[],rules:[{key:'out|vendor',label:'<script>'}]}),/Invalid remembered/);
 assert.throws(()=>C.validateState({assignments:[],rules:new Array(201).fill({key:'out|a',label:'Rent'})}),/Too many/);
});
test('reclassification without remember removes an old recurring rule',()=>{
 let s=C.assign({assignments:[],rules:[]},row,0,'Shipping',true);
 s=C.assign(s,row,0,'Operations',false);
 assert.equal(s.rules.length,0);
 assert.equal(C.resolve(s,row,0).label,'Operations');
});
