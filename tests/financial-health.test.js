const test=require('node:test');
const assert=require('node:assert/strict');
const F=require('../financial-health-core.js');

test('CSV parser handles quoted descriptions and commas',()=>{
 const rows=F.csvRows('date,description,amount\n2026-10-01,"Inventory, overseas",-$250.00\n');
 assert.equal(rows.rows[0].description,'Inventory, overseas');
 assert.equal(rows.rows[0].amount,'-$250.00');
});
test('CSV parser rejects malformed quotes and duplicate headers',()=>{
 assert.throws(()=>F.csvRows('date,amount\n2026-10-01,"oops'),/unmatched/i);
 assert.throws(()=>F.csvRows('date,DATE,amount\n2026-10-01,x,1'),/duplicate/i);
});
test('rejects wrong column mapping instead of silently showing zero',()=>{
 assert.throws(()=>F.parseSource('bank','date,description,total\n2026-10-01,test,45'),/Missing amount/);
 assert.throws(()=>F.parseSource('shopify','date,amount\n2026-10-01,40'),/Missing amount/);
});
test('Shopify and Meta CSV extract order sales and spend',()=>{
 const shop=F.parseSource('shopify','created_at,total_price\n2026-10-10,159.50\n2026-11-11,240.00');
 const meta=F.parseSource('meta','date_start,spend\n2026-11-10,35.20');
 assert.equal(shop.entries.length,2);
 assert.equal(F.total({shopify:shop.entries},'shopify',['2026-11']),240);
 assert.equal(meta.entries[0].amount,35.2);
});
test('bank inflow/outflow using single signed amount',()=>{
 const p=F.parseSource('bank','date,amount\n2026-10-01,250\n2026-10-02,-150');
 assert.equal(F.total({bank:p.entries},'bank',['2026-10']),100);
});
test('bank debit/credit columns and missing values',()=>{
 const p=F.parseSource('bank','date,debit,credit\n2026-10-01,,250\n2026-10-02,140,');
 assert.equal(F.total({bank:p.entries},'bank',['2026-10']),110);
});
test('bad dates and invalid amounts are rejected with count',()=>{
 const p=F.parseSource('bank','date,amount\n2026-13-01,40\n2026-10-01,notanumber\n2026-10-02,50');
 assert.equal(p.rejected,2);
 assert.equal(p.entries.length,1);
 assert.equal(F.month('2026-02-30'),null);
});
test('six-month window spans year boundaries',()=>{
 const x=F.monthsFor({bank:[{date:'2026-02',amount:5}]});
 assert.deepEqual(x,['2025-09','2025-10','2025-11','2025-12','2026-01','2026-02']);
});
test('13-week forecast applies commitment once and computes lowest',()=>{
 const out=F.forecast({opening:10000,receipts:1500,payments:1000,commitment:4000,due:5});
 assert.equal(out.weeks.length,13);
 assert.equal(out.closing,12500);
 assert.equal(out.weeks[4].payments,5000);
 assert.equal(out.lowest,8500);
});
test('invalid forecast inputs fail closed',()=>{
 assert.throws(()=>F.forecast({opening:100,receipts:0,payments:0,commitment:20,due:18}),/Invalid/);
 assert.throws(()=>F.forecast({opening:100,receipts:-1,payments:0,commitment:20,due:1}),/Invalid/);
 assert.throws(()=>F.forecast({opening:NaN,receipts:1,payments:0,commitment:20,due:1}),/numbers/);
});

test('payout CSV retains exact dates and payout identifiers',()=>{
 const p=F.parseSource('payouts','date,amount,payout_id\n2026-11-03,219.50,po_123');
 assert.equal(p.entries[0].day,'2026-11-03');
 assert.equal(p.entries[0].payoutId,'po_123');
});
test('uniquely matches Shopify payout to explicitly labeled bank deposit',()=>{
 const payouts=F.parseSource('payouts','date,amount\n2026-11-03,219.50').entries;
 const bank=F.parseSource('bank','date,description,amount\n2026-11-05,SHOPIFY TRANSFER,219.50').entries;
 const r=F.reconcilePayouts(payouts,bank);
 assert.equal(r.matched.length,1);
 assert.equal(r.matchedAmount,219.5);
 assert.equal(r.unmatched.length,0);
});
test('does not match unlabeled bank credits or different amounts',()=>{
 const payouts=F.parseSource('payouts','date,amount\n2026-11-03,219.50').entries;
 const bank=F.parseSource('bank','date,description,amount\n2026-11-04,Bank transfer,219.50\n2026-11-04,SHOPIFY PAYOUT,219.49').entries;
 const r=F.reconcilePayouts(payouts,bank);
 assert.equal(r.matched.length,0);
 assert.equal(r.unmatched.length,1);
});
test('ambiguous bank matches remain unresolved',()=>{
 const payouts=F.parseSource('payouts','date,amount\n2026-11-03,219.50').entries;
 const bank=F.parseSource('bank','date,description,amount\n2026-11-04,SHOPIFY ONE,219.50\n2026-11-05,SHOPIFY TWO,219.50').entries;
 const r=F.reconcilePayouts(payouts,bank);
 assert.equal(r.matched.length,0);
 assert.equal(r.ambiguous.length,1);
});
test('same bank deposit cannot satisfy two payouts',()=>{
 const payouts=F.parseSource('payouts','date,amount\n2026-11-03,219.50\n2026-11-04,219.50').entries;
 const bank=F.parseSource('bank','date,description,amount\n2026-11-05,SHOPIFY PAYOUT,219.50').entries;
 const r=F.reconcilePayouts(payouts,bank);
 assert.equal(r.matched.length,0);
 assert.equal(r.ambiguous.length,2);
});
test('invalid payout day never matches',()=>{
 const payouts=[{date:'2026-11',day:null,amount:219.5}];
 const bank=F.parseSource('bank','date,description,amount\n2026-11-05,SHOPIFY PAYOUT,219.50').entries;
 const r=F.reconcilePayouts(payouts,bank);
 assert.equal(r.matched.length,0);
 assert.equal(r.unmatched.length,1);
});

test('Shopify order continuation lines do not inflate revenue or trigger rejection',()=>{
 const p=F.parseSource('shopify','Name,Created at,Total\n#101,2026-11-01,150.25\n#101,2026-11-01,\n#102,2026-11-02,60.00');
 assert.equal(p.entries.length,2);
 assert.equal(p.skipped,1);
 assert.equal(p.rejected,0);
 assert.equal(F.total({shopify:p.entries},'shopify',['2026-11']),210.25);
});

test('Shopify refund amounts stay separate from order sales',()=>{
 const rows=F.parseSource('shopify','Name,Created at,Total,Refunded Amount\n#1,2026-11-03,120.00,20.00\n#1,2026-11-03,,\n#2,2026-11-04,40.00,0.00');
 assert.equal(rows.entries.length,2);
 assert.equal(rows.skipped,1);
 assert.equal(rows.entries[0].refundedAmount,20);
 assert.equal(F.total({shopify:rows.entries},'shopify',['2026-11']),160);
});

test('bank cash flow exposes deposits withdrawals and net in cents',()=>{
 const bank=[
  {date:'2026-11',amount:3675.65},{date:'2026-11',amount:1301.88},
  {date:'2026-11',amount:7500},{date:'2026-11',amount:-13334.50}
 ];
 const rows=F.bankCashByMonth(bank,['2026-10','2026-11','2026-12']);
 assert.equal(rows[0].available,false);
 assert.equal(rows[0].transactions,0);
 assert.deepEqual(rows[1],{month:'2026-11',available:true,transactions:4,deposits:12477.53,withdrawals:-13334.5,net:-856.97});
 assert.equal(rows[2].available,false);
});
test('bank cash flow distinguishes observed zero net from a missing month',()=>{
 const bank=[{date:'2026-11',amount:100},{date:'2026-11',amount:-100}];
 const rows=F.bankCashByMonth(bank,['2026-10','2026-11']);
 assert.equal(rows[0].available,false);
 assert.equal(rows[1].available,true);
 assert.equal(rows[1].net,0);
});

test('Mercury bank reporting window is not shifted by newer Shopify orders',()=>{
 const sources={bank:[{date:'2026-06',amount:100},{date:'2026-11',amount:200}],shopify:[{date:'2026-12',amount:50}]};
 const bankMonths=F.monthsForSource(sources,'bank');
 const shopifyMonths=F.monthsForSource(sources,'shopify');
 assert.deepEqual(bankMonths,['2026-06','2026-07','2026-08','2026-09','2026-10','2026-11']);
 assert.equal(shopifyMonths.at(-1),'2026-12');
 assert.equal(F.bankCashByMonth(sources.bank,bankMonths).reduce((sum,x)=>sum+x.net,0),300);
});
test('reporting window does not equate missing bank months to observed zero',()=>{
 const sources={bank:[{date:'2026-06',amount:100},{date:'2026-11',amount:200}]};
 const rows=F.bankCashByMonth(sources.bank,F.monthsForSource(sources,'bank'));
 assert.equal(rows.length,6);
 assert.equal(rows.filter(x=>x.available).length,2);
 assert.equal(rows.find(x=>x.month==='2026-07').available,false);
});

test('payouts older than bank coverage are not called missing money',()=>{
 const payouts=[{day:'2025-11-10',amount:100},{day:'2026-11-10',amount:220}];
 const bank=[{day:'2026-11-11',amount:220,description:'Shopify'}];
 const result=F.reconcilePayouts(payouts,bank);
 assert.equal(result.matched.length,1);
 assert.equal(result.outsideCoverage.length,1);
 assert.equal(result.unmatched.length,0);
});
