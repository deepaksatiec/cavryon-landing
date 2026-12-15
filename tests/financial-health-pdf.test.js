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
 assert.equal(rows.length,1);
 assert.equal(rows[0].amount,null);
 assert.match(rows[0].warning,/Multiple monetary/);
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

test('supports yearless month/day bank statement layouts after year verification',()=>{
 const c=P.extractBankCandidates([
  {page:1,text:'06/03 Merchant services -45.00 1,504.00'},
  {page:1,text:'06/04 Stripe transfer 225.00'},
  {page:2,text:'Jun 05 ACH PAYMENT -75.00'}
 ],{statementYear:2026});
 assert.equal(c.length,3);
 assert.equal(c[0].day,'2026-06-03');
 assert.equal(c[0].amount,null);
 assert.match(c[0].warning,/Multiple monetary/);
 assert.equal(c[1].amount,null);
 assert.equal(c[2].amount,-75);
});
test('yearless dates are never guessed without a verified statement year',()=>{
 assert.equal(P.extractBankCandidates(['06/03 ACH PAYMENT -75.00']).length,0);
 assert.equal(P.statementDate('06/03',2026),'2026-06-03');
 assert.equal(P.statementDate('06/03',null),null);
});
test('yearless candidate can be corrected and manually confirmed',()=>{
 const c=P.extractBankCandidates(['06/03 ACH PAYMENT 75.00'],{statementYear:2026});
 assert.equal(c.length,1);
 assert.equal(c[0].amount,null);
 const clean=P.validateReviewedRows([{day:c[0].day,description:c[0].description,amount:'-75.00'}]);
 assert.equal(clean[0].amount,-75);
});

test('exposes statement amount candidates without automatically selecting running balance',()=>{
 const [row]=P.extractBankCandidates(['06/01 Facebook ••2572 89.16 1234.00'],{statementYear:2026});
 assert.equal(row.day,'2026-06-01');
 assert.equal(row.description,'Facebook ••2572');
 assert.equal(row.amount,null);
 assert.deepEqual(row.candidateAmounts.map(c=>c.magnitude),[89.16,1234]);
 assert.equal(row.candidateAmounts[0].sign,null);
 assert.match(row.warning,/Multiple monetary/);
});
test('single unsigned PDF amount stays for explicit directional review',()=>{
 const [row]=P.extractBankCandidates(['06/01 Facebook ••2572 89.16'],{statementYear:2026});
 assert.equal(row.amount,null);
 assert.deepEqual(row.candidateAmounts.map(c=>c.magnitude),[89.16]);
 assert.equal(row.candidateAmounts[0].sign,null);
});

test('uses uniquely signed negative transaction with unsigned running balance',()=>{
 const [row]=P.extractBankCandidates(['06/01 Facebook ••2572 -89.16 1234.00'],{statementYear:2026,unsignedMeansInflow:true});
 assert.equal(row.amount,-89.16);
 assert.equal(row.candidateAmounts.length,2);
});
test('positive standalone transaction is money in when user confirms statement convention',()=>{
 const [row]=P.extractBankCandidates(['06/02 CUSTOMER DEPOSIT 140.50'],{statementYear:2026,unsignedMeansInflow:true});
 assert.equal(row.amount,140.5);
});
test('unsigned amount with running balance stays ambiguous even when positive convention enabled',()=>{
 const [row]=P.extractBankCandidates(['06/02 TRANSFER 140.50 2200.00'],{statementYear:2026,unsignedMeansInflow:true});
 assert.equal(row.amount,null);
});
test('two signed monetary values stay unresolved to avoid confusing running balance',()=>{
 const [row]=P.extractBankCandidates(['06/02 TRANSFER -140.50 -2200.00'],{statementYear:2026,unsignedMeansInflow:true});
 assert.equal(row.amount,null);
});
