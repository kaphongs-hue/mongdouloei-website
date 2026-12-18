const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
test('public fallback uses only verified local photos and has no availability data',()=>{
 const src=read('public-room-fallback.js');
 const ctx={};vm.runInNewContext(src.replace(/export const /g,'var '),ctx);
 assert.equal(ctx.FALLBACK_ROOMS.length,5);
 for(const r of ctx.FALLBACK_ROOMS){assert.equal(r.active,undefined);assert.equal(r.price,undefined);assert.equal(r.availability,undefined);for(const p of r.galleryImageUrls||[])assert.ok(fs.existsSync(path.join(root,p)));}
});
test('published public pages are read-only and render fallback before fetching data',()=>{
 const booking=read('booking.html'),index=read('index.html');
 assert.doesNotMatch(booking,/createPublicBooking|generatePromptPayQR|getPublicPaymentStatus|<form\b|<input\b/i);
 assert.match(booking,/let rooms=FALLBACK_ROOMS\.slice\(\),availability=\{\}/);
 assert.match(booking,/renderGallery\(\);renderCalendar\(\);load\(\)/);
 assert.match(index,/renderRooms\(FALLBACK_ROOMS\)/);
 assert.match(index,/booking\.html\?embed=calendar/);
 assert.match(booking,/id="roomFilter"/);
 assert.match(booking,/grid-template-columns:repeat\(7,minmax\(0,1fr\)\)/);
 assert.doesNotMatch(booking,/<table\b/);
 assert.doesNotMatch(index,/getDocs\(query\(collection\(db,'rooms'\)/);
 for(const html of [booking,index]){
  const script=html.match(/<script type="module">([\s\S]*?)<\/script>/)[1].replace(/^\s*import\s+\{[^}]*\}\s+from\s+['"][^'"]+['"];?\s*$/gm,'');
  new vm.Script(script);
 }
});

test('monthly calendar does not treat absent or past availability as vacant',()=>{
 const html=read('booking.html');
 const body=html.slice(html.indexOf('function stateFor('),html.indexOf('function renderSummary()'));
 const ctx={availability:{a:{'2026-12-20':'available'},b:{'2026-12-20':'unavailable'}},todayKey:'2026-12-18'};
 vm.runInNewContext(body,ctx);
 assert.equal(ctx.stateFor({id:'a'},'2026-12-17'),'unknown');
 assert.equal(ctx.dayState('2026-12-19',[{id:'a'},{id:'b'}]).cls,'unknown');
 assert.equal(ctx.dayState('2026-12-20',[{id:'a'},{id:'b'}]).label,'1 ว่าง');
 assert.equal(ctx.dayState('2026-12-20',[{id:'a'},{id:'c'}]).cls,'mixed');
 assert.equal(ctx.dayState('2026-12-20',[{id:'b'},{id:'c'}]).cls,'unknown');
});
