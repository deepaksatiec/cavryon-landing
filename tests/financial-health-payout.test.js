const test=require('node:test'),assert=require('node:assert/strict');
globalThis.CavryonFinance=require('../financial-health-core.js');
const P=require('../financial-health-payout.js');
test('direct payout CSV accepts a differently named net amount column',()=>{
 const parsed=P.parse('Payout Date,Net Payout Amount,Payout ID\n2026-11-02,250.15,p1\n2026-11-03,42.17,p2');
 assert.equal(parsed.entries.length,2);
 assert.equal(parsed.entries[0].amount,250.15);
 assert.equal(parsed.metadata.amountColumn,'netpayoutamount');
});
test('Shopify transaction export selects Net over gross Amount and groups by payout ID',()=>{
 const csv='Transaction Date,Type,Order,Payout Status,Payout Date,Amount,Fee,Net,Payout ID\n'+
 '2026-11-01,charge,1001,paid,2026-11-04,100.00,3.00,97.00,P-001\n'+
 '2026-11-02,charge,1002,paid,2026-11-04,40.00,1.00,39.00,P-001\n'+
 '2026-11-03,refund,1002,paid,2026-11-04,-20.00,0.00,-20.00,P-001';
 const report=P.parse(csv);
 assert.equal(report.entries.length,1);
 assert.equal(report.entries[0].amount,116);
 assert.equal(report.entries[0].day,'2026-11-04');
 assert.equal(report.metadata.grouping,'payout ID');
});
test('transaction export without payout ID requires confirmation before auto import',()=>{
 const inspection=P.inspect('Transaction Date,Type,Payout Status,Payout Date,Amount,Fee,Net\n2026-11-01,charge,paid,2026-11-04,100,3,97');
 assert.equal(inspection.isTransactionLevel,true);
 assert.equal(inspection.payoutId,null);
 assert.equal(inspection.date,'payoutdate');
 assert.equal(inspection.amount,'net');
 const result=P.parse('Transaction Date,Type,Payout Status,Payout Date,Amount,Fee,Net\n2026-11-01,charge,paid,2026-11-04,100,3,97\n2026-11-02,charge,paid,2026-11-04,40,1,39');
 assert.equal(result.metadata.needsReview,true);
 assert.equal(result.entries.length,1);
 assert.equal(result.entries[0].amount,136);
});
test('skips pending payout transactions and refuses non-USD',()=>{
 const csv='Payout Date,Net,Type,Payout Status\n2026-11-01,25.00,charge,paid\n2026-11-02,45.00,charge,pending';
 const report=P.parse(csv);
 assert.equal(report.entries.length,1);
 assert.equal(report.skipped,1);
 assert.throws(()=>P.parse('Payout Date,Net,Currency\n2026-11-01,40.00,EUR'),/Non-USD/);
});
test('unknown column name can be selected manually, gross-only sales columns rejected',()=>{
 const csv='Disbursement Date,Settlement Value\n2026-11-01,235.25';
 const info=P.inspect(csv);assert.equal(info.needsMapping,true);
 const report=P.parse(csv,{dateColumn:'Disbursement Date',amountColumn:'Settlement Value'});
 assert.equal(report.entries[0].amount,235.25);
 assert.throws(()=>P.parse('Payout Date,Gross Sales\n2026-11-01,250',{dateColumn:'Payout Date',amountColumn:'Gross Sales'}),/not a reliable net payout/);
});
test('ambiguous report without a valid net payout cannot be silently imported',()=>{
 const info=P.inspect('Transaction Date,Gross Sales,Fees,Refunds\n2026-11-01,300.00,10.00,20.00');
 assert.equal(info.needsMapping,true);
 assert.throws(()=>P.parse('Transaction Date,Gross Sales,Fees,Refunds\n2026-11-01,300.00,10.00,20.00'),/Unable to identify/);
});

test('real Shopify Payouts export with Total column keeps same-day payouts separate',()=>{
 const csv='Payout Date,Status,Charges,Refunds,Adjustments,Marketplace Sales Tax,Advances,Reserved Funds,Fees,Retried Amount,Total,Currency,Bank Reference\n'+
 '2026-11-30,paid,650.00,0.00,0.00,0.00,0.00,0.00,27.92,0.00,622.08,USD,111000022592129\n'+
 '2026-11-30,paid,78.00,0.00,0.00,0.00,0.00,0.00,3.53,0.00,74.47,USD,1054763127614\n'+
 '2026-11-04,paid,135.00,0.00,0.00,0.00,0.00,0.00,2.13,0.00,132.87,USD,111000026158534\n'+
 '2026-11-15,paid,0.00,92.00,0.00,0.00,0.00,0.00,0.00,0.00,-92.00,USD,';
 const info=P.inspect(csv);
 assert.equal(info.isPayoutSummary,true);
 assert.equal(info.amount,'total');
 assert.equal(info.payoutId,'bankreference');
 assert.equal(info.needsMapping,false);
 const result=P.parse(csv);
 assert.equal(result.entries.length,3);
 assert.equal(result.nonpositive,1);
 assert.equal(result.entries[0].amount,622.08);
 assert.equal(result.entries[1].amount,74.47);
 assert.equal(result.entries[0].day,result.entries[1].day);
 assert.equal(result.metadata.grouping,'one row per payout (same-day payouts remain separate)');
});
