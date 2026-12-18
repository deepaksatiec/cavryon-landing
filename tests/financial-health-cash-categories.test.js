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

test('custom category moves only unclassified cash and keeps statement totals unchanged',()=>{
 global.CavryonCustomCash=require('../financial-health-custom-cash.js');
 const first={date:'2026-11',day:'2026-11-02',amount:-55,description:'Shipping warehouse'};
 const second={date:'2026-11',day:'2026-11-03',amount:275,description:'Marketplace credit'};
 let memory={assignments:[],rules:[]};
 memory=global.CavryonCustomCash.assign(memory,first,0,'Shipping',true);
 memory=global.CavryonCustomCash.assign(memory,second,0,'Wholesale receipts',false);
 const report=C.monthData([first,second],'2026-11',memory);
 assert.equal(report.net,220);
 assert.equal(report.deposits,275);
 assert.equal(report.withdrawals,-55);
 assert.equal(report.outbound.find(x=>x.label==='Shipping (custom)').total,55);
 assert.equal(report.inbound.find(x=>x.label==='Wholesale receipts (custom)').total,275);
 assert.equal(report.outbound.find(x=>x.key==='other-out').total,0);
 assert.ok(C.csv(report).includes('Shipping (custom)'));
});
test('remembered exact-description rule applies to following month, but not other text',()=>{
 global.CavryonCustomCash=require('../financial-health-custom-cash.js');
 let state=global.CavryonCustomCash.assign({assignments:[],rules:[]},
 {date:'2026-11',day:'2026-11-05',amount:-41,description:'Cloud tools monthly'},0,'Software',true);
 const next=C.monthData([{date:'2026-12',day:'2026-12-02',amount:-42,description:'Cloud tools monthly'},
  {date:'2026-12',day:'2026-12-05',amount:-50,description:'Other tool'}],'2026-12',state);
 assert.equal(next.outbound.find(x=>x.label==='Software (custom)').total,42);
 assert.equal(next.outbound.find(x=>x.key==='other-out').total,50);
});

test('cash CSV provides category provenance and stable import row references',()=>{
 global.CavryonCustomCash=require('../financial-health-custom-cash.js');
 const manual={date:'2026-11',day:'2026-11-03',amount:-25,description:'Local courier',source:'mercury-Nov.pdf',page:2};
 const rememberedSource={date:'2026-10',day:'2026-10-02',amount:-40,description:'Cloud platform monthly'};
 const repeated={date:'2026-11',day:'2026-11-09',amount:-45,description:'Cloud platform monthly',source:'mercury-Nov.pdf',page:3};
 const automatic={date:'2026-11',day:'2026-11-10',amount:120,description:'Shopify ACH CREDIT',source:'mercury-Nov.pdf',page:3};
 let state=global.CavryonCustomCash.assign({assignments:[],rules:[]},manual,0,'Shipping',false);
 state=global.CavryonCustomCash.assign(state,rememberedSource,0,'Software',true);
 const report=C.monthData([manual,repeated,automatic],'2026-11',state);
 const lines=C.csv(report).split('\r\n').map(x=>x.match(/("(?:[^"]|"")*"(?:,|$))/g)?.map(y=>y.replace(/,$/,'').slice(1,-1).replace(/""/g,'"')));
 const header=lines[0],records=lines.slice(1);
 const byDescription=description=>{
  const row=records.find(x=>x[header.indexOf('description')]===description);
  return Object.fromEntries(header.map((key,i)=>[key,row?.[i]]));
 };
 assert.equal(records.length,3);
 assert.equal(byDescription('Local courier').classification_origin,'manual');
 assert.equal(byDescription('Local courier').bank_row_index,'0');
 assert.equal(byDescription('Local courier').page,'2');
 assert.equal(byDescription('Local courier').category_key,'custom-out::Shipping');
 assert.equal(byDescription('Cloud platform monthly').classification_origin,'remembered');
 assert.equal(byDescription('Cloud platform monthly').bank_row_index,'1');
 assert.equal(byDescription('Shopify ACH CREDIT').classification_origin,'description');
 assert.equal(byDescription('Shopify ACH CREDIT').bank_row_index,'2');
 assert.equal(byDescription('Shopify ACH CREDIT').category_key,'shopify');
 assert.equal(report.net,50);
});
