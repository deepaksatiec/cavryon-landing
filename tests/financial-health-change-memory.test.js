const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../financial-health-change-memory.js');
const R=require('../financial-health-review-memory.js');
test('month-specific notes can be reused as unapproved historical context',()=>{
 let notes=C.save([],{month:'2026-10',key:'meta',direction:'out',label:'Meta bank debits',owner:'Founder',note:'Reviewed invoices and confirmed two separate billing transactions.'},'2026-10-31T12:00:00Z');
 assert.equal(C.prior(notes,'2026-11','meta','out').month,'2026-10');
 assert.equal(C.prior(notes,'2026-11','meta','in'),null);
 assert.equal(C.current(notes,'2026-11','meta','out'),null);
 notes=C.save(notes,{month:'2026-11',key:'meta',direction:'out',owner:'Founder',note:'Need to verify new campaign charges.'},'2026-11-30T12:00:00Z');
 assert.equal(C.prior(notes,'2026-12','meta','out').month,'2026-11');
 assert.equal(C.prior(notes,'2026-11','meta','out').month,'2026-10');
 assert.equal(notes.length,2);
});
test('editing existing note keeps one record for same month and category',()=>{
 let notes=C.save([],{month:'2026-11',key:'wire',direction:'out',owner:'Founder',note:'Verify supplier documents.'},'2026-11-30');
 notes=C.save(notes,{month:'2026-11',key:'wire',direction:'out',owner:'Owner',note:'Supplier receipt checked; fee still needs review.'},'2026-12-01');
 assert.equal(notes.length,1);assert.match(notes[0].note,/Supplier receipt/);
});
test('reject empty notes, unowned notes, invalid months, and malformed backups',()=>{
 assert.throws(()=>C.save([],{month:'2026-11',key:'meta',direction:'out',owner:'',note:'Long enough valid note'}),/who reviewed/);
 assert.throws(()=>C.save([],{month:'2026-11',key:'meta',direction:'out',owner:'A',note:'Short'}),/meaningful/);
 assert.throws(()=>C.save([],{month:'2026-13',key:'meta',direction:'out',owner:'A',note:'Long enough valid note'}),/Invalid cash category/);
 assert.throws(()=>C.validate([{month:'2026-11',key:'meta',direction:'out',owner:'A',note:'long enough',at:'x'},{month:'2026-11',key:'meta',direction:'out',owner:'B',note:'another note',at:'y'}]),/Duplicate/);
});
test('review backup safely round-trips user cash decisions without auto approval',()=>{
 const notes=C.save([],{month:'2026-11',key:'meta',direction:'out',owner:'Founder',note:'Reviewed source rows and flagged Meta billing for follow-up.'},'2026-12-01');
 const exported=R.pack({changeNotes:notes});
 const restored=R.unpack(exported);
 assert.deepEqual(restored.changeNotes,notes);
 assert.deepEqual(restored.evidence,[]);
 assert.throws(()=>R.unpack(JSON.stringify({...JSON.parse(exported),changeNotes:[{month:'2026-11',key:'meta',direction:'out',owner:'X',note:'Invalid imported note',at:'today',direction:'sideways'}]})),/Invalid|Unsupported/);
});
test('older backups lacking change notes remain supported',()=>{
 const restored=R.unpack(R.pack({}));
 assert.deepEqual(restored.changeNotes,[]);
});
