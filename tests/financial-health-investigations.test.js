const test=require('node:test'),assert=require('node:assert/strict');
const I=require('../financial-health-investigations.js');
test('new case starts open and editable without posting financial changes',()=>{
 const c=I.initial('2026-11','supplier');assert.equal(c.status,'open');assert.equal(c.history.length,0);
 const edited=I.edit(c,{owner:'Controller',resolution:'Invoice #123 reviewed'});
 assert.equal(edited.owner,'Controller');assert.equal(c.owner,'');
});
test('cannot close investigation without owner, decision and reviewed evidence',()=>{
 let c=I.initial('2026-11','marketing');
 let out=I.transition(c,'closed',{total:3,reviewed:0},'2026-12-17');
 assert.equal(out.issues.length,3);assert.equal(out.caseData.status,'open');
 c=I.edit(c,{owner:'Founder',resolution:'Reviewed Meta invoice #F42'});
 out=I.transition(c,'closed',{total:3,reviewed:2},'2026-12-17');
 assert.match(out.issues.join(' '),/Review and classify every/);
 assert.equal(out.caseData.history.length,0);
});
test('case can move from in-review to closed and reopen with decision audit trail',()=>{
 let c=I.edit(I.initial('2026-11','supplier'),{owner:'Founder',resolution:'Supplier receipt attached; classified fee separately'});
 c=I.transition(c,'in-review',{total:2,reviewed:1},'2026-12-17T00:00:00Z').caseData;
 c=I.transition(c,'closed',{total:2,reviewed:2},'2026-12-17T00:05:00Z').caseData;
 assert.equal(c.status,'closed');assert.equal(c.history.length,2);
 assert.equal(c.history[1].reviewed,2);
 c=I.transition(c,'open',{total:2,reviewed:2},'2026-12-17T00:06:00Z').caseData;
 assert.equal(c.history.length,3);
 const csv=I.exportCSV([c]);assert.ok(csv.includes('Supplier receipt attached'));
 assert.ok(csv.includes('2026-12-17T00:05:00Z'));
});
test('invalid identity and unknown status are rejected',()=>{
 assert.throws(()=>I.initial('tomorrow','marketing'),/Invalid/);
 assert.throws(()=>I.transition(I.initial('2026-11','marketing'),'approved'),/Unsupported/);
});