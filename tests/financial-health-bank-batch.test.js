const test=require('node:test'),assert=require('node:assert/strict');
const B=require('../financial-health-bank-batch.js');
function item(month,day,deposits,withdrawals,opening){
 const closing=Number((opening+deposits+withdrawals).toFixed(2));
 return B.validatedStatement({
  validated:true,transactions:[{date:month,day,amount:deposits},{date:month,day,amount:withdrawals}],
  summary:{closing,opening,deposits,withdrawals},actual:{deposits,withdrawals},
  dailyBalances:[{day,balance:closing}]
 },month+'.pdf');
}
test('combine different verified months without replacing an earlier one',()=>{
 const a=item('2026-11','2026-11-30',12477.53,-13334.5,2354.89);
 const b=item('2026-12','2026-12-30',100,-30,1497.92);
 const result=B.merge([],[b,a]);
 assert.deepEqual(result.statements.map(x=>x.month),['2026-11','2026-12']);
 assert.equal(result.transactions.length,4);
 assert.equal(B.totals(result.statements).closing,1567.92);
 assert.equal(B.totals(result.statements).deposits,12577.53);
});
test('duplicate month in batch or later upload is rejected without doubling bank totals',()=>{
 const a=item('2026-11','2026-11-30',100,-50,100);
 const b=item('2026-11','2026-11-30',100,-50,100);
 const result=B.merge([],[a,b]);
 assert.equal(result.statements.length,1);
 assert.equal(result.rejected.length,1);
 assert.equal(B.totals(result.statements).deposits,100);
 const again=B.merge(result.statements,[a]);
 assert.equal(again.added.length,0);assert.equal(again.rejected.length,1);
});
test('reject unreconciled and multi-month PDF records',()=>{
 assert.throws(()=>B.validatedStatement({validated:false,transactions:[{date:'2026-11'}]},'bad.pdf'),/not reconciled/);
 assert.throws(()=>B.validatedStatement({validated:true,transactions:[{date:'2026-11'},{date:'2026-12'}],summary:{closing:10},actual:{deposits:0,withdrawals:0},dailyBalances:[]},'mixed.pdf'),/one distinct/);
});

test('adjacent statements must carry closing balance into next opening balance',()=>{
 const july=item('2026-07','2026-07-31',110,-30,100);
 const august=item('2026-08','2026-08-31',20,-5,180);
 const valid=B.continuity([august,july]);
 assert.equal(valid.passed,true);
 assert.equal(valid.matched.length,1);
 assert.equal(valid.issues.length,0);
});
test('warn if both statements reconcile alone but balances disagree across months',()=>{
 const july=item('2026-07','2026-07-31',110,-30,100);
 const august=item('2026-08','2026-08-31',20,-5,300);
 const result=B.continuity([july,august]);
 assert.equal(result.passed,false);
 assert.equal(result.issues[0].type,'balance-mismatch');
 assert.equal(result.issues[0].previousClose,180);
 assert.equal(result.issues[0].currentOpen,300);
});
test('missing intermediary statement reports a gap and not a balance failure',()=>{
 const july=item('2026-07','2026-07-31',110,-30,100);
 const september=item('2026-09','2026-09-30',20,-5,180);
 const result=B.continuity([july,september]);
 assert.equal(result.passed,false);
 assert.equal(result.issues[0].type,'missing-month');
});
