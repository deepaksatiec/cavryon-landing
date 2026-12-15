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
