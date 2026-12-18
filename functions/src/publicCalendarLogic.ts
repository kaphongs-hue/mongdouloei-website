export type Room = {id:string;name:string;capacity:number;pricingMode?:string};
export type Booking = {id?:string;roomName?:unknown;roomId?:unknown;checkIn?:unknown;checkOut?:unknown;guests?:unknown;status?:unknown;bookingId?:unknown;confirmed?:unknown;expiresAt?:unknown};
export type Lock = {bookingId?:unknown};
export const dayKey = (d:Date) => d.toISOString().slice(0,10);
export function monthDays(month:string):string[] {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error('Invalid month');
  const [y,m]=month.split('-').map(Number);
  if(y<2000||y>2100) throw new Error('Invalid year');
  return Array.from({length:new Date(Date.UTC(y,m,0)).getUTCDate()},(_,i)=>dayKey(new Date(Date.UTC(y,m-1,i+1))));
}
function dateOnly(v:unknown):string|null {
  if(typeof v!=='string')return null;
  const s=v.slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;
  const d=new Date(s+'T00:00:00Z');
  return Number.isFinite(d.valueOf())&&dayKey(d)===s?s:null;
}
export function computeAvailability(rooms:Room[],bookings:Booking[],days:string[],today:string,hasUnverifiedReservations=false) {
  const result:Record<string,Record<string,'available'|'unavailable'|'unknown'>>=Object.create(null);
  for(const room of rooms){
    const values:Record<string,'available'|'unavailable'|'unknown'>=Object.create(null);result[room.id]=values;
    const related=bookings.filter(b=>b.roomName===room.name&&b.status!=='ยกเลิกแล้ว');
    const duplicate=rooms.filter(r=>r.name===room.name).length!==1;
    // Fail closed when booking dates or room identifiers are ambiguous.
    const ambiguous=duplicate||bookings.some(b=>b.status!=='ยกเลิกแล้ว'&&(typeof b.roomName!=='string'||!b.roomName.trim()))||related.some(b=>!dateOnly(b.checkIn)||!dateOnly(b.checkOut)||dateOnly(b.checkIn)!>=dateOnly(b.checkOut)!);
    for(const d of days){
      if(d<today||ambiguous){values[d]='unknown';continue;}
      const overlaps=related.filter(b=>dateOnly(b.checkIn)!<=d&&dateOnly(b.checkOut)!>d);
      if(room.pricingMode==='per_guest'){
        if(!Number.isInteger(room.capacity)||room.capacity<1||overlaps.some(b=>typeof b.guests!=='number'||!Number.isInteger(b.guests)||b.guests<1)){values[d]='unknown';continue;}
        values[d]=overlaps.reduce((sum,b)=>sum+Number(b.guests),0)>=room.capacity?'unavailable':'available';
      }else values[d]=overlaps.length?'unavailable':'available';
    }
    // Until other reservation sources are mapped, never advertise a potentially false vacancy.
    if(hasUnverifiedReservations){for(const d of days){if(values[d]==='available')values[d]='unknown';}}
  }
  return result;
}

// Read-only reconciliation of the observed Firebase schema.
export function reconcileReservations(rooms:Room[], bookings:Booking[], pending:Booking[], locks:Lock[], days:string[], today:string){
 const byId=new Map(bookings.filter(b=>b.id).map(b=>[b.id,b]));
 const result:Booking[]=[];
 let unresolvedLocks=0,unmapped=0,linkedPending=0,blockingPending=0;
 const first=days[0]&&days[0]>today?days[0]:today,last=days[days.length-1];
 const relevant=(b:Booking)=>{
  const start=dateOnly(b.checkIn),end=dateOnly(b.checkOut);
  return !start||!end||start>=end||(!last||start<=last&&end>first);
 };
 const add=(b:Booking)=>{
  if(b.status==='ยกเลิกแล้ว'||!relevant(b))return;
  const byName=rooms.filter(r=>r.name===b.roomName);
  const byRoomId=typeof b.roomId==='string'&&b.roomId?rooms.find(r=>r.id===b.roomId):undefined;
  if(byRoomId&&byName.length===0&&!b.roomName){result.push({...b,roomName:byRoomId.name});return;}
  if(byName.length!==1||(typeof b.roomId==='string'&&b.roomId&&byName[0]?.id!==b.roomId)){unmapped++;return;}
  result.push(b);
 };
 bookings.forEach(add);
 // A lock linked to an existing booking is not a second dated reservation.
 for(const lock of locks){if(typeof lock.bookingId!=='string'||!byId.has(lock.bookingId))unresolvedLocks++;}
 for(const p of pending){
  if(p.status==='ยกเลิกแล้ว'||!relevant(p))continue;
  const linked=typeof p.bookingId==='string'?byId.get(p.bookingId):undefined;
  if(linked&&linked.status!=='ยกเลิกแล้ว'&&linked.roomName===p.roomName&&dateOnly(linked.checkIn)===dateOnly(p.checkIn)&&dateOnly(linked.checkOut)===dateOnly(p.checkOut)&&linked.guests===p.guests&&(!p.roomId||rooms.some(r=>r.id===p.roomId&&r.name===linked.roomName))){linkedPending++;continue;}
  // Keep future holds blocked until the legacy pending expiry contract is verified.
  blockingPending++;add(p);
 }
 return {bookings:result,hasUnverifiedReservations:unresolvedLocks>0||unmapped>0,diagnostics:{unresolvedLocks,unmapped,linkedPending,blockingPending}};
}
