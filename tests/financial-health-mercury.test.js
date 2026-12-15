const test=require('node:test'),assert=require('node:assert/strict');
const M=require('../financial-health-mercury.js');
const cover=[{page:1,text:'Mercury November 2026 statement'},
 {page:1,text:'Beginning Balance $100.00'}, {page:1,text:'Total withdrawals −$40.00'},
 {page:1,text:'Total deposits $50.00'}, {page:1,text:'Statement balance $110.00'}];
const transactions=[
 {page:2,text:'Nov 01 Shopify ACH In $50.00 $150.00'},
 {page:2,text:'Nov 02 Facebook ••4460 −$40.00 $110.00'}];
test('Mercury parser reconciles signed transactions and does not count running balance',()=>{
 const r=M.extract([...cover,...transactions]);
 assert.equal(r.validated,true);assert.equal(r.transactions.length,2);
 assert.equal(r.actual.deposits,50);assert.equal(r.actual.withdrawals,-40);
 assert.equal(r.summary.closing,110);assert.equal(r.dailyBalances.length,2);
});
test('Mercury rejects missing transaction lines and wrong statement balance',()=>{
 let r=M.extract([...cover,transactions[0]]);
 assert.equal(r.validated,false);
 r=M.extract([...cover.slice(0,-1),{page:1,text:'Statement balance $111.00'},...transactions]);
 assert.equal(r.validated,false);
});
test('Mercury carries dates across pages and handles negative Unicode minus',()=>{
 const rows=[...cover,{page:2,text:'Nov 01 Shopify ACH In $50.00 $150.00'},
 {page:3,text:'Nov 02 Facebook ••4460 −$40.00 $110.00'}];
 const r=M.extract(rows);assert.equal(r.validated,true);
 assert.equal(r.transactions[1].day,'2026-11-02');
});
test('Unrecognized PDFs fall through to manual review',()=>{
 assert.equal(M.extract([{page:1,text:'Some other bank statement'}]),null);
});
