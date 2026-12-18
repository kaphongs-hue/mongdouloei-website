const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const compiled=fs.readFileSync(path.join(__dirname,'../lib/getPublicRoomCalendar.js'),'utf8');
const logic=require('../lib/publicCalendarLogic.js');
const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const month=today.slice(0,7);
const tomorrow=new Date(Date.parse(today+'T00:00:00Z')+86400000).toISOString().slice(0,10);
function harness({locks=[],pending=[],bookings=[],failBookings=false}={}){
 const calls=[];
 const rows={rooms:[{id:'room-a',name:'บ้าน A',active:true,price:1500,capacity:2,coverImageUrl:'https://example.com/room.jpg',galleryImageUrls:['https://example.com/room.jpg','https://example.com/thoe-01.jpg','javascript:alert(1)'],cleaningStatus:'private-marker'}],bookings,bookingLocks:locks,pendingBookings:pending};
 const db={collection(name){calls.push(name);let result=rows[name];let projection;
 const q={where(field,op,value){assert.equal(op,'==');result=result.filter(r=>r[field]===value);return q;},select(...fields){projection=fields;return q;},limit(n){result=result.slice(0,n);return q;},async get(){if(failBookings&&name==='bookings')throw Error('mock denied');const docs=result.map((r,i)=>({id:r.id||String(i),data:()=>projection?Object.fromEntries(projection.map(k=>[k,r[k]])):r}));return {docs,size:docs.length,empty:!docs.length};}};return q;},async runTransaction(fn,opts){assert.equal(opts.readOnly,true);return fn({get:q=>q.get()});}};
 class HttpsError extends Error{constructor(code,message){super(message);this.code=code;}}
 const exports={};
 vm.runInNewContext(compiled,{exports,require(id){switch(id){case 'firebase-functions/v2/https':return {onCall:(_opts,handler)=>handler,HttpsError};case 'firebase-admin/app':return {getApps:()=>[{}],initializeApp:()=>{throw Error('unexpected init')}};case 'firebase-admin/firestore':return {getFirestore:()=>db};case './publicCalendarLogic':return logic;default:throw Error('unexpected module '+id);}},Date,Intl,URL,Promise});
 return {call:data=>exports.getPublicRoomCalendar({data}),calls};
}
test('callable catalog returns approved room fields and no internal room fields; no booking query',async()=>{
 const h=harness();const r=await h.call({});assert.equal(r.rooms.length,1);assert.equal(r.rooms[0].galleryImageUrls.length,1);assert.equal(r.rooms[0].cleaningStatus,undefined);assert.equal(r.month,null);assert.deepEqual(h.calls,['rooms']);
});
test('callable uses the actual monthly calculation; no raw guest values returned',async()=>{
 const h=harness({bookings:[{roomName:'บ้าน A',checkIn:today,checkOut:tomorrow,status:'ยืนยันแล้ว',guestName:'PRIVATE_GUEST',phone:'PRIVATE_PHONE'}]});
 const r=await h.call({month});assert.equal(r.availability['room-a'][today],'unavailable');assert.equal(r.availabilityLimited,false);assert.doesNotMatch(JSON.stringify(r),/PRIVATE_GUEST|PRIVATE_PHONE/);assert.deepEqual(h.calls,['rooms','bookings','bookingLocks','pendingBookings']);
});
test('linked locks do not suppress otherwise vacant days; orphan locks do',async()=>{
 const booking={id:'old',roomName:'บ้าน A',checkIn:'2020-01-01',checkOut:'2020-01-02',status:'ยืนยันแล้ว'};
 const linked=harness({bookings:[booking],locks:[{bookingId:'old'}]});const r=await linked.call({month});assert.equal(r.availabilityLimited,false);assert.equal(r.availability['room-a'][today],'available');
 const orphan=harness({locks:[{bookingId:'missing'}]});const x=await orphan.call({month});assert.equal(x.availabilityLimited,true);assert.equal(x.availability['room-a'][today],'unknown');
});
test('mapped pending row blocks only its nights',async()=>{
 const h=harness({pending:[{roomId:'room-a',roomName:'บ้าน A',checkIn:today,checkOut:tomorrow,confirmed:false,status:'รอมัดจำ'}]});
 const r=await h.call({month});assert.equal(r.availabilityLimited,false);assert.equal(r.availability['room-a'][today],'unavailable');
});
test('invalid month rejected before reading Firestore',async()=>{
 const h=harness();await assert.rejects(h.call({month:'bad'}),e=>e.code==='invalid-argument');assert.equal(h.calls.length,0);
});
test('catalog remains accessible independently when reservation reads fail',async()=>{
 const h=harness({failBookings:true});await assert.rejects(h.call({month}),/mock denied/);const r=await h.call({});assert.equal(r.rooms.length,1);
});
