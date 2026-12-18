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
 assert.doesNotMatch(index,/getDocs\(query\(collection\(db,'rooms'\)/);
 for(const html of [booking,index]){
  const script=html.match(/<script type="module">([\s\S]*?)<\/script>/)[1].replace(/^\s*import\s+\{[^}]*\}\s+from\s+['"][^'"]+['"];?\s*$/gm,'');
  new vm.Script(script);
 }
});
