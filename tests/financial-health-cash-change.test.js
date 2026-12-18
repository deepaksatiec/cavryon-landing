const test=require('node:test'),assert=require('node:assert/strict');
const Change=require('../financial-health-cash-change.js');
const Cash=require('../financial-health-cash-categories.js');
test('adjacent months compare bank cash and exact source rows',()=>{
 const rows=[
  {date:'2026-10',day:'2026-10-01',description:'Shopify transfer',amount:100},
  {date:'2026-10',day:'2026-10-02',description:'Meta Platforms',amount:-50},
  {date:'2026-11',day:'2026-11-01',description:'Shopify transfer',amount:140},
  {date:'2026-11',day:'2026-11-02',description:'Meta Platforms',amount:-90}
 ];
 const result=Change.compare(Cash.monthData(rows,'2026-11'),Cash.monthData(rows,'2026-10'));
 assert.equal(result.available,true);assert.equal(result.netPrevious,50);assert.equal(result.netCurrent,50);
 assert.equal(result.netDelta,0);
 const meta=result.changes.find(x=>x.key==='meta');
 assert.equal(meta.previous,50);assert.equal(meta.current,90);assert.equal(meta.delta,40);
 assert.equal(meta.percent,80);assert.equal(meta.currentRows[0].description,'Meta Platforms');
 assert.equal(result.changes.find(x=>x.key==='shopify').delta,40);
});
test('missing previous month cannot be assumed zero',()=>{
 const current=Cash.monthData([{date:'2026-11',description:'Bank fee',amount:-10}],'2026-11');
 const gap=Change.compare(current,Cash.monthData([],'2026-10'));
 assert.equal(gap.available,false);assert.match(gap.reason,/2026-10/);
 assert.equal(Change.previousMonth('2026-01'),'2025-12');
});
test('new category has no percentage baseline and still shows a source reference',()=>{
 const tx=[{date:'2026-10',day:'2026-10-02',amount:25,description:'Other deposit'},
 {date:'2026-11',day:'2026-11-04',amount:70,description:'Shopify transfer'}];
 const result=Change.compare(Cash.monthData(tx,'2026-11'),Cash.monthData(tx,'2026-10'));
 const cat=result.changes.find(x=>x.key==='shopify');
 assert.equal(cat.previous,0);assert.equal(cat.current,70);assert.equal(cat.percent,null);
 assert.equal(cat.currentRows[0].index,1);
});
test('cash direction categories remain separate and totals are preserved',()=>{
 const rows=[{date:'2026-10',amount:100,description:'BOFA external transfer'},
 {date:'2026-11',amount:150,description:'BOFA external transfer'},
 {date:'2026-11',amount:-20,description:'BOFA external transfer'}];
 const comparison=Change.compare(Cash.monthData(rows,'2026-11'),Cash.monthData(rows,'2026-10'));
 assert.equal(comparison.changes.find(x=>x.key==='bofa-in').delta,50);
 assert.equal(comparison.changes.find(x=>x.key==='bofa-out').delta,20);
 assert.equal(comparison.netCurrent,130);
});
