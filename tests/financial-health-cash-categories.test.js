const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../financial-health-cash-categories.js');
test('all cash categories sum exactly to actual bank totals including transfers',()=>{
 const tx=[
  {date:'2026-11',day:'2026-11-01',description:'Shopify ACH CREDIT',amount:3675.65},
  {date:'2026-11',day:'2026-11-02',description:'Transfer from Bank of America',amount:7500},
  {date:'2026-11',day:'2026-11-03',description:'Paypal deposit',amount:1301.88},
  {date:'2026-11',day:'2026-11-04',description:'Facebook Ads Debit',amount:-7427.8},
  {date:'2026-11',day:'2026-11-05',description:'Intl. Wire Payment supplier',amount:-4998.54},
  {date:'2026-11',day:'2026-11-05',description:'Wire transfer fee',amount:-49.99},
  {date:'2026-11',day:'2026-11-06',description:'Shipping charges',amount:-858.17}
 ];
 const report=C.monthData(tx,'2026-11');
 assert.equal(report.rows,7);
 assert.equal(report.deposits,12477.53);
 assert.equal(report.withdrawals,-13334.5);
 assert.equal(report.net,-856.97);
 assert.equal(report.inbound.find(x=>x.key==='shopify').total,3675.65);
 assert.equal(report.inbound.find(x=>x.key==='bofa-in').total,7500);
 assert.equal(report.inbound.find(x=>x.key==='other-in').total,1301.88);
 assert.equal(report.outbound.find(x=>x.key==='meta').total,7427.8);
 assert.equal(report.outbound.find(x=>x.key==='wire').total,4998.54);
 assert.equal(report.outbound.find(x=>x.key==='fees').total,49.99);
 assert.equal(report.outbound.find(x=>x.key==='other-out').total,858.17);
 assert.equal(report.outbound.find(x=>x.key==='bofa-out').total,0);
 assert.match(C.csv(report),/Wire transfer fee/);
});
test('bank of america inbound and outbound are transfers, not revenue or expenses',()=>{
 const r=C.monthData([{date:'2026-10',amount:200,description:'BOFA External Transfer'},
 {date:'2026-10',amount:-75,description:'Transfer to Bank of America'}],'2026-10');
 assert.equal(r.inbound.find(x=>x.key==='bofa-in').total,200);
 assert.equal(r.outbound.find(x=>x.key==='bofa-out').total,75);
 assert.equal(r.inbound.find(x=>x.key==='shopify').total,0);
});
test('unknown deposits and debits stay unclassified and never disappear from totals',()=>{
 const r=C.monthData([{date:'2026-11',amount:99.99,description:'Deposit pending review'},
 {date:'2026-11',amount:-31.19,description:'Unknown ACH'}],'2026-11');
 assert.equal(r.deposits,99.99);assert.equal(r.withdrawals,-31.19);
 assert.equal(r.inbound.find(x=>x.key==='other-in').total,99.99);
 assert.equal(r.outbound.find(x=>x.key==='other-out').total,31.19);
});
test('missing bank month differs from observed zero net',()=>{
 const missing=C.monthData([],'2026-11');
 assert.equal(missing.available,false);
 const zero=C.monthData([{date:'2026-11',amount:10,description:'credit'},{date:'2026-11',amount:-10,description:'debit'}],'2026-11');
 assert.equal(zero.available,true);assert.equal(zero.net,0);
});
test('classification reflects bank description only',()=>{
 assert.equal(C.classify({amount:-23,description:'Facebook Ads Billing'}),'meta');
 assert.equal(C.classify({amount:-12,description:'Intl Wire Payment processing fee'}),'fees');
 assert.equal(C.classify({amount:123,description:'Random cash'}),'other-in');
});
