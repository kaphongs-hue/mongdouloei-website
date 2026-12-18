// Read-only live parity probe. Outputs only counts and room/day statuses.
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const require=createRequire(fileURLToPath(new URL('../functions/package.json',import.meta.url)));
const {initializeApp,applicationDefault}=require('firebase-admin/app');
const {getFirestore}=require('firebase-admin/firestore');
const {reconcileReservations,computeAvailability,monthDays}=require('../functions/lib/publicCalendarLogic.js');
const db=getFirestore(initializeApp({projectId:'booking-f90a4',credential:applicationDefault()}));
const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
try{
 const [rs,bs,ps,ls]=await db.runTransaction(tx=>Promise.all([
  tx.get(db.collection('rooms').where('active','==',true).select('name','capacity','pricingMode').limit(101)),
  tx.get(db.collection('bookings').select('roomName','checkIn','checkOut','guests','status').limit(5001)),
  tx.get(db.collection('pendingBookings').select('roomId','roomName','checkIn','checkOut','guests','status','bookingId','confirmed','expiresAt').limit(1001)),
  tx.get(db.collection('bookingLocks').select('bookingId').limit(1001))
 ]),{readOnly:true});
 if(rs.size>100||bs.size>5000||ps.size>1000||ls.size>1000)throw Error('Snapshot exceeded safe limit');
 const rooms=rs.docs.map(d=>({id:d.id,...d.data()}));
 const bookings=bs.docs.map(d=>({id:d.id,...d.data()}));
 const pending=ps.docs.map(d=>d.data());
 const locks=ls.docs.map(d=>d.data());
 const reports=[];
 for(let i=0;i<=12;i++){
  const date=new Date(today.slice(0,7)+'-01T00:00:00Z');date.setUTCMonth(date.getUTCMonth()+i);
  const month=date.toISOString().slice(0,7),days=monthDays(month);
  const resolved=reconcileReservations(rooms,bookings,pending,locks,days,today);
  const matrix=computeAvailability(rooms,resolved.bookings,days,today,resolved.hasUnverifiedReservations);
  const counts=rooms.map(r=>({room:r.name,...Object.fromEntries(['available','unavailable','unknown'].map(s=>[s,days.filter(d=>d>=today&&matrix[r.id][d]===s).length]))}));
  reports.push({month,...resolved.diagnostics,limited:resolved.hasUnverifiedReservations,...(i===0?{counts,todayStatuses:rooms.map(r=>({room:r.name,status:matrix[r.id][today]}))}:{unknown:counts.reduce((n,r)=>n+r.unknown,0)})});
 }
 console.log(JSON.stringify({project:'booking-f90a4',today,rooms:rooms.length,bookings:bs.size,pendingBookings:ps.size,locks:ls.size,expiredPending:pending.filter(p=>p.confirmed===false&&p.expiresAt?.toMillis?.()<=Date.now()).length,reports},null,2));
}catch(e){console.error('Read-only parity probe failed:',e?.code||e?.message||'unknown');process.exitCode=1;}
