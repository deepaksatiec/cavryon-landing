const test=require('node:test'),assert=require('node:assert/strict');
const M=require('../financial-health-review-memory.js');
const source={id:'2026-11-marketing-7',month:'2026-11',date:'2026-11-12',amount:-125.45,description:'Facebook ••4460 ads'};
test('backup and restore draft case and individual classification without raw bank files',()=>{
 const text=M.pack({cases:[{month:'2026-11',category:'marketing',owner:'Founder',resolution:'See invoice 13',status:'closed',history:[]}],
  decisions:[[source.id,{classification:'Advertising charge — confirm invoice',note:'Invoice 13',reviewed:true}]],rows:[source]});
 const r=M.unpack(text);
 assert.equal(r.cases.length,1);assert.equal(r.cases[0].owner,'Founder');
 assert.equal(r.cases[0].priorStatus,'closed');assert.equal(r.evidence[0].reviewed,false);
 assert.equal(r.evidence[0].category,'marketing');
 assert.equal(r.evidence[0].month,'2026-11');
 assert.equal(M.candidates(source,r.evidence).length,1);
 assert.ok(!text.includes('account number'));
});
test('later month suggests same merchant, never claims reviewed or auto-applies',()=>{
 const r=M.unpack(M.pack({rows:[source],decisions:[[source.id,{classification:'Advertising charge — confirm invoice',reviewed:true}]]}));
 const later={...source,id:'2026-12-marketing-2',month:'2026-12',date:'2026-12-15',amount:-147.05,description:'Facebook *7544 charge'};
 const suggestion=M.candidates(later,r.evidence);
 assert.equal(suggestion.length,1);
 assert.equal(suggestion[0].classification,'Advertising charge — confirm invoice');
 assert.equal(suggestion[0].reviewed,false);
 assert.equal(M.candidates({...later,id:'2026-12-supplier-1'},r.evidence).length,0);
});
test('same-month exact row can be suggested after reimport without auto-marking reviewed',()=>{
 const r=M.unpack(M.pack({rows:[source],decisions:[[source.id,{classification:'Bank fee',reviewed:true}]]}));
 assert.equal(M.candidates(source,r.evidence).length,1);
 assert.equal(r.evidence[0].reviewed,false);
});
test('invalid, untrusted or unsupported backup is rejected',()=>{
 assert.throws(()=>M.unpack('{'),/Not a valid/);
 assert.throws(()=>M.unpack('{"format":"cavryon-review-memory","version":2,"evidence":[],"cases":[]}'),/Unsupported/);
 assert.throws(()=>M.unpack(JSON.stringify({format:'cavryon-review-memory',version:1,cases:[],evidence:[{fingerprint:'x',month:'2026-11',category:'marketing',classification:'Force payment approval'}]})),/Invalid saved evidence/);
});

test('unrelated wire payments do not inherit each other’s inventory classification',()=>{
 const wire={id:'2026-11-supplier-id',month:'2026-11',date:'2026-11-15',amount:-1700,description:'International wire Vendor A'};
 const restored=M.unpack(M.pack({rows:[wire],decisions:[[wire.id,{classification:'Inventory / supplier — confirm invoice',reviewed:true}]]}));
 const other={id:'2026-12-supplier-another',month:'2026-12',date:'2026-12-16',amount:-2600,description:'International wire Vendor B'};
 assert.equal(M.candidates(other,restored.evidence).length,0);
});
