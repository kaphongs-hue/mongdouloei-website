const {test}=require('node:test');const assert=require('node:assert/strict');
const {computeAvailability,monthDays}=require('../lib/publicCalendarLogic.js');
const days=['2026-12-18','2026-12-19','2026-12-20','2026-12-21'];
const room={id:'a',name:'บ้าน A',capacity:2};
const booking={roomName:'บ้าน A',checkIn:'2026-12-18T00:00:00.000',checkOut:'2026-12-20T00:00:00.000',status:'ยืนยันแล้ว',guests:2};
const check=(rooms,bookings,today='2026-12-18')=>computeAvailability(rooms,bookings,days,today).a;
test('checkout day free and overlapping nights occupied',()=>{const v=check([room],[booking]);assert.equal(v[days[0]],'unavailable');assert.equal(v[days[1]],'unavailable');assert.equal(v[days[2]],'available')});
test('cancelled ignored',()=>assert.equal(check([room],[{...booking,status:'ยกเลิกแล้ว'}])[days[0]],'available'));
test('past dates unknown',()=>assert.equal(check([room],[],'2026-12-19')[days[0]],'unknown'));
test('waiting deposit stays occupied until cancelled',()=>assert.equal(check([room],[{...booking,status:'รอมัดจำ'}])[days[0]],'unavailable'));
test('malformed date fails closed',()=>assert.equal(check([room],[{...booking,checkOut:'bad'}])[days[0]],'unknown'));
test('per guest capacity',()=>{const r={...room,pricingMode:'per_guest'};assert.equal(check([r],[{...booking,guests:1}])[days[0]],'available');assert.equal(check([r],[booking])[days[0]],'unavailable')});
test('duplicate names unknown',()=>assert.equal(check([room,{...room,id:'b'}],[])[days[0]],'unknown'));
test('leap month',()=>assert.equal(monthDays('2028-02').length,29));
test('missing room name unknown',()=>assert.equal(check([room],[{...booking,roomName:null}])[days[0]],'unknown'));
test('invalid guest count unknown',()=>assert.equal(check([{...room,pricingMode:'per_guest'}],[{...booking,guests:'2'}])[days[0]],'unknown'));

test('unverified reservation sources suppress vacancies but preserve confirmed occupied nights',()=>{const v=computeAvailability([room],[booking],days,'2026-12-18',true).a;assert.equal(v[days[0]],'unavailable');assert.equal(v[days[2]],'unknown');});
test('unverified reservation sources cannot produce a green day in an empty booking calendar',()=>{const v=computeAvailability([room],[],days,'2026-12-18',true).a;assert.ok(Object.values(v).every(s=>s==='unknown'));});

const {reconcileReservations}=require('../lib/publicCalendarLogic.js');
test('pending blocks its actual nights without suppressing unrelated days',()=>{
 const p={...booking,roomId:'a',bookingId:null,confirmed:false,status:'รอมัดจำ'};
 const r=reconcileReservations([room],[],[p],[],days,days[0]);
 assert.equal(r.hasUnverifiedReservations,false);const v=computeAvailability([room],r.bookings,days,days[0],r.hasUnverifiedReservations).a;assert.equal(v[days[0]],'unavailable');assert.equal(v[days[2]],'available');
});
test('linked lock is not an independent booking; orphan lock fails closed',()=>{
 const b={...booking,id:'id1'};assert.equal(reconcileReservations([room],[b],[],[{bookingId:'id1'}],days,days[0]).hasUnverifiedReservations,false);assert.equal(reconcileReservations([room],[b],[],[{bookingId:'missing'}],days,days[0]).hasUnverifiedReservations,true);
});
test('future pending hold remains blocked regardless of unverified expiry policy',()=>{
 const p={...booking,roomId:'a',status:'รอมัดจำ',confirmed:false,bookingId:null,expiresAt:0};assert.equal(reconcileReservations([room],[],[p],[],days,days[0]).bookings.length,1);
});
test('linked identical pending is not double counted',()=>{
 const b={...booking,id:'id1'};const p={...booking,roomId:'a',bookingId:'id1',confirmed:true};
 const r=reconcileReservations([room],[b],[p],[],days,days[0]);assert.equal(r.bookings.length,1);assert.equal(r.diagnostics.linkedPending,1);
});
test('unmatched historical room is ignored, unmatched current room suppresses vacancies',()=>{
 const b={...booking,roomName:'old house'};assert.equal(reconcileReservations([room],[{...b,checkIn:'2020-01-01',checkOut:'2020-01-02'}],[],[],days,days[0]).hasUnverifiedReservations,false);assert.equal(reconcileReservations([room],[b],[],[],days,days[0]).hasUnverifiedReservations,true);
});
