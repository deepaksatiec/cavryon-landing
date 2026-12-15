const test=require('node:test');
const assert=require('node:assert/strict');
const P=require('../financial-health-pdf.js');

test('recognizes signed transactions from text-based statement lines',()=>{
 const candidates=P.extractBankCandidates([
  {page:1,text:'12/02/2026 ONLINE PAYMENT -$120.50'},
  {page:1,text:'12/03/2026 SHOPIFY PAYOUT $250.00 CR'},
  {page:2,text:'2026-12-04 VENDOR CREDIT $30.50 CR'},
  {page:2,text:'12/05/2026 SHIPPING COST 25.90 DR'}
 ]);
 assert.equal(candidates.length,4);
 assert.deepEqual(candidates.map(x=>x.amount),[-120.5,250,30.5,-25.9]);
 assert.equal(candidates[0].day,'2026-12-02');
 assert.equal(candidates[2].page,2);
});
test('ambiguous unsigned amounts stay blank until owner reviews sign',()=>{
 const [row]=P.extractBankCandidates(['12/06/2026 COFFEE SHOP $8.50']);
 assert.equal(row.amount,null);
 assert.throws(()=>P.validateReviewedRows([{day:row.day,description:row.description,amount:''}]),/Review/);
});
test('does not mistake opening balance, invalid dates, or multi-amount rows for transactions',()=>{
 const rows=P.extractBankCandidates([
  '12/01/2026 OPENING BALANCE -$500.00',
  '02/30/2026 SOME MERCHANT -$50.00',
  '12/02/2026 VENDOR -$40.00 $700.00',
  'Statement number 2026-12-01'
 ]);
 assert.equal(rows.length,0);
});
test('validates owner-reviewed rows and retains dates',()=>{
 const out=P.validateReviewedRows([{day:'2026-12-08',description:'Office supplies',amount:'-59.99'}]);
 assert.deepEqual(out,[{date:'2026-12',day:'2026-12-08',amount:-59.99,description:'Office supplies',source:'reviewed-bank-pdf'}]);
});
test('rejects invalid reviewed amounts and empty selections',()=>{
 assert.throws(()=>P.validateReviewedRows([]),/No transactions/);
 assert.throws(()=>P.validateReviewedRows([{day:'2026-12-01',description:'vendor',amount:'NaN'}]),/Review/);
 assert.throws(()=>P.validateReviewedRows([{day:'2026-12-01',description:'vendor',amount:'0'}]),/Invalid amount/);
});
