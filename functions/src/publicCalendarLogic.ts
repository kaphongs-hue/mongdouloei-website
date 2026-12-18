export type Room = {id:string;name:string;capacity:number;pricingMode?:string};
export type Booking = {roomName?:unknown;checkIn?:unknown;checkOut?:unknown;guests?:unknown;status?:unknown};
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
