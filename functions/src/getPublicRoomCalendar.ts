import {onCall,HttpsError} from 'firebase-functions/v2/https';
import {getApps,initializeApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {computeAvailability,monthDays,Booking,Lock,reconcileReservations} from './publicCalendarLogic';
if(!getApps().length)initializeApp();
const db=getFirestore();
const excluded=['thoe-01.jpg','thoe-02.jpg','thoe-06.jpg','thoe-08.jpg'];
const todayBangkok=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const text=(v:unknown,max=500)=>typeof v==='string'?v.trim().slice(0,max):'';
const num=(v:unknown,fallback:number)=>typeof v==='number'&&Number.isFinite(v)?v:fallback;
function publicImage(v:unknown):string {
  const s=text(v,4096);if(!s||excluded.some(x=>s.toLowerCase().includes(x)))return '';
  try{const u=new URL(s,'https://xn--72c0azbgo9b4eqc.com/');if(u.protocol!=='https:'||u.username||u.password)return '';if(u.hostname==='kaphongs-hue.github.io'&&u.pathname.startsWith('/mongdouloei-website/images/'))return u.pathname.slice('/mongdouloei-website/'.length);return u.href;}catch{return '';}
}
// Share a bounded, read-only snapshot between requests on this instance for 30 seconds.
// maxInstances and caching are not hard quotas; verify billing/read volume before rollout.
type Snapshot={bookings:Booking[];pendingBookings:Booking[];locks:Lock[];at:number};
let bookingCache:Snapshot|undefined;
let pending:Promise<Snapshot>|undefined;
async function bookingSnapshot(){
  if(bookingCache&&Date.now()-bookingCache.at<30000)return bookingCache;
  if(!pending)pending=(async()=>{
    // Project only availability fields; read reservation sources consistently.
    const [snap,locks,pendingBookings]=await db.runTransaction(async tx=>Promise.all([
      tx.get(db.collection('bookings').select('roomName','checkIn','checkOut','guests','status').limit(5001)),
      tx.get(db.collection('bookingLocks').select('bookingId').limit(1001)),
      tx.get(db.collection('pendingBookings').select('roomId','roomName','checkIn','checkOut','guests','status','bookingId','confirmed').limit(1001)),
    ]),{readOnly:true});
    if(snap.size>5000||locks.size>1000||pendingBookings.size>1000)throw new HttpsError('resource-exhausted','ข้อมูลการจองเกินขอบเขต กรุณาติดต่อที่พัก');
    const bookings:Booking[]=snap.docs.map(doc=>({id:doc.id,...doc.data()}));
    const pendingRows:Booking[]=pendingBookings.docs.map(doc=>doc.data());
    return bookingCache={bookings,pendingBookings:pendingRows,locks:locks.docs.map(doc=>({bookingId:doc.data().bookingId})),at:Date.now()};
  })().finally(()=>{pending=undefined;});
  return pending;
}
export const getPublicRoomCalendar=onCall({region:'asia-southeast1',maxInstances:3,timeoutSeconds:30},async(request)=>{
  const month=request.data?.month;
  const today=todayBangkok();
  const first=today.slice(0,7);
  const endDate=new Date(first+'-01T00:00:00Z');endDate.setUTCMonth(endDate.getUTCMonth()+12);
  const last=endDate.toISOString().slice(0,7);
  let days:string[]=[];
  if(month!==undefined&&month!==null){if(typeof month!=='string'||month<first||month>last)throw new HttpsError('invalid-argument','เดือนอยู่นอกช่วงที่รองรับ');try{days=monthDays(month);}catch{throw new HttpsError('invalid-argument','รูปแบบเดือนไม่ถูกต้อง');}}
  const roomSnap=await db.collection('rooms').where('active','==',true).limit(101).get();
  if(roomSnap.size>100)throw new HttpsError('resource-exhausted','ข้อมูลห้องพักมากเกินกำหนด');
  const rooms=roomSnap.docs.map(doc=>{
    const r=doc.data();const urls=[r.coverImageUrl,...(Array.isArray(r.galleryImageUrls)?r.galleryImageUrls:[]),...(Array.isArray(r.imageUrls)?r.imageUrls:[]),...(Array.isArray(r.images)?r.images.map((v:unknown)=>typeof v==='string'?v:(v as {url?:unknown;src?:unknown}|null)?.url??(v as {src?:unknown}|null)?.src):[]),r.imageUrl].map(publicImage).filter(Boolean);
    const pics=Array.from(new Set(urls)).slice(0,100);
    const amenities=(Array.isArray(r.amenities)?r.amenities:[]).map((v:unknown)=>text(v,100)).filter(Boolean).slice(0,20);
    return {id:doc.id,name:text(r.name,160),active:true,capacity:num(r.capacity,0),price:num(r.price,0),detail:text(r.detail,2000),emoji:text(r.emoji,16),pricingMode:text(r.pricingMode,32),sortOrder:num(r.sortOrder,999),amenities,coverImageUrl:pics[0]||'',galleryImageUrls:pics};
  }).filter(r=>r.name).sort((a,b)=>a.sortOrder-b.sortOrder||a.name.localeCompare(b.name,'th'));
  let availability:ReturnType<typeof computeAvailability>|Record<string,never>={};
  let updatedAt=Date.now();
  let availabilityLimited=false;
  if(days.length){
    const snapshot=await bookingSnapshot();
    // A waiting booking remains occupied until cancelled by existing staff/expiry logic.
    // No writes, transactions, expiry or audit-log changes happen in this endpoint.
    const resolved=reconcileReservations(rooms,snapshot.bookings,snapshot.pendingBookings,snapshot.locks,days,today);
    availabilityLimited=resolved.hasUnverifiedReservations;
    availability=computeAvailability(rooms,resolved.bookings,days,today,availabilityLimited);
    updatedAt=snapshot.at;
  }
  return {month:month??null,rooms,availability,updatedAt:new Date(updatedAt).toISOString(),availabilityLimited};
});
