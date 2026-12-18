const test=require('node:test'),assert=require('node:assert/strict');
const P=require('../financial-health-pilot.js');
test('a finished measured review yields a comparison only with a real manual baseline',()=>{
 let s=P.create('2026-11');s=P.start(s,1000);s=P.stop(s,601000);
 let m=P.metrics(s,700000,5,1);assert.equal(m.elapsedMinutes,10);assert.equal(m.measuredSavingsMinutes,null);
 s=P.baseline(s,15);m=P.metrics(s,700000,5,1);
 assert.equal(m.measuredSavingsMinutes,5);assert.equal(m.reviewed,5);assert.equal(m.casesClosed,1);
});
test('ongoing review never claims savings; multiple timers accumulate measured duration',()=>{
 let s=P.baseline(P.create('2026-12'),20);
 s=P.start(s,1000);assert.equal(P.metrics(s,121000).measuredSavingsMinutes,null);
 s=P.stop(s,121000);s=P.start(s,200000);s=P.stop(s,380000);
 assert.equal(P.metrics(s,400000).elapsedMinutes,5);
 assert.equal(P.metrics(s,400000).measuredSavingsMinutes,15);
});
test('reused classification is counted as a draft action, not as a reviewed transaction',()=>{
 const s=P.recordReuse(P.create('2026-12'));
 const m=P.metrics(s,0,0,0);
 assert.equal(m.reuseApplied,1);assert.equal(m.reviewed,0);assert.equal(m.measuredSavingsMinutes,null);
});
test('invalid baseline and times do not produce fake savings',()=>{
 assert.throws(()=>P.baseline(P.create('2026-11'),-4),/Baseline/);
 assert.throws(()=>P.stop(P.start(P.create('2026-11'),100),90),/Invalid/);
 assert.equal(P.baseline(P.create('2026-11'),'').baselineMinutes,null);
});
test('pilot CSV includes baseline and observed outcomes',()=>{
 let s=P.baseline(P.create('2026-11'),12);s=P.stop(P.start(s,0),300000);
 const csv=P.exportCSV([P.metrics(s,300000,10,2)]);
 assert.match(csv,/comparison_baseline_minutes/);
 assert.match(csv,/"5","12","7"/);
});