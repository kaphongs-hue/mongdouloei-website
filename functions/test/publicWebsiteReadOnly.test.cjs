const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=(p)=>fs.readFileSync(path.join(__dirname,'../..',p),'utf8');
test('replacement public page has no booking or payment call or guest form',()=>{
 const html=source('booking.html');
 assert.match(html,/getPublicRoomCalendar/);
 assert.doesNotMatch(html,/createPublicBooking|generatePromptPayQR|getPublicPaymentStatus|<form\b|<input\b/i);
 assert.match(html,/https:\/\/m\.me\/Hitakland/);
 const match=html.match(/<script type="module">([\s\S]*?)<\/script>/);
 assert.ok(match);
 // Syntax-only: the module contains dynamic imports, not static imports.
 new vm.Script(match[1]);
});
test('homepage uses public calendar catalog instead of reading private rooms directly',()=>{
 const html=source('index.html');
 assert.match(html,/getPublicRoomCalendar/);
 assert.doesNotMatch(html,/getDocs\(query\(collection\(db,'rooms'\)/);
 assert.match(html,/booking\.html\?embed=calendar/);
 assert.doesNotMatch(html,/จองบ้านนี้|เช็กห้องว่างและจอง/);
});
test('read-only callable does not contain Firestore mutation operations or return raw booking records',()=>{
 const ts=source('functions/src/getPublicRoomCalendar.ts');
 assert.doesNotMatch(ts,/\.(?:batch|set|update|delete|create|add)\s*\(/);
 assert.match(ts,/\{readOnly:true\}/);
 assert.match(ts,/select\('roomName','checkIn','checkOut','guests','status'\)/);
 assert.match(ts,/return \{month:month\?\?null,rooms,availability,updatedAt:/);
});
test('public booking callable rejects before reading or creating a booking',()=>{
 const ts=source('functions/src/createPublicBooking.ts');
 const guard=ts.indexOf('if (!publicOnlineBookingEnabled)');
 const disabled=ts.indexOf('const publicOnlineBookingEnabled = false;');
 const read=ts.indexOf('const roomSnap = await');
 assert.ok(disabled>=0&&guard>disabled&&read>guard);
 assert.match(ts.slice(guard,read),/throw new HttpsError\("failed-precondition"/);
});
