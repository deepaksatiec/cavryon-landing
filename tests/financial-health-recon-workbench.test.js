const test=require('node:test'),assert=require('node:assert/strict');
const F=require('../financial-health-core.js');
const W=require('../financial-health-recon-workbench.js');
test('one-to-one verified November payout retains reference, bank row, date and proof',()=>{
 const payouts=[
  {day:'2026-11-30',date:'2026-11',amount:622.08,payoutId:'refA'},
  {day:'2026-11-30',date:'2026-11',amount:74.47,payoutId:'refB'}];
 const bank=[
  {day:'2026-11-30',date:'2026-11',amount:622.08,description:'Shopify ACH In'},
  {day:'2026-11-30',date:'2026-11',amount:74.47,description:'Shopify ACH In'}];
 const rows=W.create(payouts,bank,F.reconcilePayouts(payouts,bank));
 assert.equal(rows.length,2);
 assert.deepEqual(W.summary(rows),{matched:2,matchedAmount:696.55,unmatched:0,ambiguous:0,coverage:0,bankOnly:0});
 assert.equal(rows[0].difference,0);assert.equal(rows[0].days,0);
 assert.equal(rows[0].payoutReference,'refA');
 assert.equal(rows[0].bankDescription,'Shopify ACH In');
 assert.equal(W.filter(rows,'2026-11','matched').length,2);
 assert.ok(W.csv(rows).includes('refA'));
});
test('unmatched, coverage missing, and bank-only remain distinct',()=>{
 const payouts=[
  {day:'2026-11-02',date:'2026-11',amount:150,payoutId:'x'},
  {day:'2026-10-01',date:'2026-10',amount:250,payoutId:'y'}];
 const bank=[{day:'2026-11-03',date:'2026-11',amount:200,description:'Shopify'}];
 const rows=W.create(payouts,bank,F.reconcilePayouts(payouts,bank));
 assert.equal(rows.find(x=>x.payoutReference==='x').status,'unmatched');
 assert.equal(rows.find(x=>x.payoutReference==='x').proposedBankAmount,200);
 assert.equal(rows.find(x=>x.payoutReference==='y').status,'coverage');
 assert.equal(rows.find(x=>x.status==='bank-only').bankAmount,200);
 assert.equal(W.summary(rows).bankOnly,1);
});
test('CSV escapes descriptions and never exports invented matches',()=>{
 const rows=[{status:'unmatched',payoutDate:'2026-11-01',payoutReference:'abc',payoutAmount:40,bankDate:'',bankAmount:null,difference:null,days:null,bankDescription:'"quoted",merchant',reason:'No match',action:'Investigate'}];
 const output=W.csv(rows);
 assert.ok(output.includes('"""quoted"",merchant"'));
 assert.ok(output.includes('"No match"'));
 assert.equal(output.split('\r\n').length,2);
});
