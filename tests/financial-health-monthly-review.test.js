const test=require('node:test'),assert=require('node:assert/strict');
const R=require('../financial-health-monthly-review.js');
const verified={month:'2026-11',verified:true,summary:{opening:2354.89,closing:1497.92}};
const base={
 month:'2026-11',
 bank:[
  {date:'2026-11',day:'2026-11-01',description:'Shopify ACH In',amount:3675.65},
  {date:'2026-11',day:'2026-11-02',description:'Bank of America Transfer In',amount:7500},
  {date:'2026-11',day:'2026-11-03',description:'PayPal ACH In',amount:1301.88},
  {date:'2026-11',day:'2026-11-04',description:'Facebook ••4460',amount:-7427.80},
  {date:'2026-11',day:'2026-11-05',description:'Intl. Wire Payment',amount:-4998.54},
  {date:'2026-11',day:'2026-11-06',description:'Other withdrawals and fees',amount:-908.16}
 ],
 shopify:[{date:'2026-11',amount:5189.45,refundedAmount:82}],
 meta:[],payouts:[{date:'2026-11',day:'2026-11-01',amount:3675.65}],
 reconciliation:[{month:'2026-11',status:'matched',payoutAmount:3675.65}],
 statements:[verified]
};
test('November review tracks bank cash distinct from Shopify gross orders',()=>{
 const r=R.build(base);
 assert.equal(r.bank.deposits,12477.53);
 assert.equal(r.bank.withdrawals,-13334.50);
 assert.equal(r.bank.net,-856.97);
 assert.equal(r.bank.closing,1497.92);
 assert.equal(r.shopify.orderTotal,5189.45);
 assert.equal(r.shopify.refundTotal,82);
 assert.equal(r.payouts.matchedAmount,3675.65);
 assert.ok(r.findings.some(f=>f.key==='marketing'&&f.status==='review'&&f.detail.includes('7427.80')));
 assert.ok(r.findings.some(f=>f.key==='supplier'&&f.detail.includes('4998.54')));
});
test('missing sources are not converted into zero or verified cash',()=>{
 const r=R.build({month:'2026-11',bank:[],shopify:[],payouts:[],meta:[],statements:[],reconciliation:[]});
 assert.equal(r.bank.available,false);
 assert.equal(r.bank.verified,false);
 assert.equal(r.bank.closing,null);
 assert.equal(r.shopify.available,false);
 assert.equal(r.findings.find(f=>f.key==='bank').status,'missing');
 assert.equal(r.findings.find(f=>f.key==='payouts').status,'missing');
 assert.match(R.csv(r),/bank_closing_usd"?,?""/);
});
test('unknown bank classification is not represented as accounting expense',()=>{
 const r=R.build({...base,bank:[{date:'2026-11',day:'2026-11-04',description:'Transfer to owner',amount:-500}]});
 assert.equal(r.bank.withdrawals,-500);
 assert.equal(r.findings.find(x=>x.key==='marketing').status,'missing');
 assert.equal(r.findings.some(x=>x.key==='supplier'),false);
});
test('month filter excludes activity from other months and only uses matching statement',()=>{
 const r=R.build({...base,month:'2026-10'});
 assert.equal(r.bank.available,false);
 assert.equal(r.bank.closing,null);
 assert.equal(r.shopify.available,false);
 assert.equal(r.payouts.matched,0);
});
test('exceptions produce investigation action rather than fabricated resolution',()=>{
 const r=R.build({...base,reconciliation:[
  {month:'2026-11',status:'matched',payoutAmount:100},
  {month:'2026-11',status:'unmatched',payoutAmount:200},
  {month:'2026-11',status:'bank-only'}
 ]});
 assert.equal(r.findings.find(x=>x.key==='payouts').status,'review');
 assert.equal(r.payouts.unresolved,1);
 assert.equal(r.payouts.bankOnly,1);
});

test('marketing finding can be traced to underlying bank descriptions pages and exact cents',()=>{
 const r=R.build({...base,bank:[
  {date:'2026-11',day:'2026-11-01',description:'Facebook ••4460',amount:-7427.80,page:4,source:'mercury-statement'},
  {date:'2026-11',day:'2026-11-01',description:'Intl. Wire Payment',amount:-4998.54,page:2,source:'mercury-statement'},
  {date:'2026-11',day:'2026-11-02',description:'Unidentified transfer',amount:-49.99,page:5,source:'mercury-statement'}]
 });
 assert.equal(r.evidence.marketing.count,1);
 assert.equal(r.evidence.marketing.total,7427.8);
 assert.equal(r.evidence.marketing.rows[0].page,4);
 assert.equal(r.evidence.marketing.rows[0].description,'Facebook ••4460');
 assert.equal(r.evidence.supplier.count,1);
 assert.equal(r.evidence.supplier.total,4998.54);
 assert.equal(r.evidence.supplier.rows[0].source,'mercury-statement');
 assert.equal(r.evidence.supplier.rows[0].amount,-4998.54);
});
test('a wire-like entry is not implicitly certified as inventory expense',()=>{
 const r=R.build({...base,bank:[{date:'2026-11',day:'2026-11-02',amount:-49.99,description:'International Wire Payment fee',page:5}]});
 assert.equal(r.evidence.supplier.total,49.99);
 assert.match(r.findings.find(f=>f.key==='supplier').detail,/may be inventory, fees or other cash transfers/);
});

test('evidence decision identity stays fixed if an earlier bank month is inserted',()=>{
 const nov={date:'2026-11',day:'2026-11-11',amount:-25.05,description:'Facebook Ads card',page:2};
 const before=R.evidence({month:'2026-11',bank:[nov]}).marketing.rows[0].id;
 const after=R.evidence({month:'2026-11',bank:[{date:'2026-06',day:'2026-06-01',amount:15,description:'Deposit'},nov]}).marketing.rows[0].id;
 assert.equal(before,after);
});
