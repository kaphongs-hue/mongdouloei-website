// Read-only schema preflight. Run only in the owner's authorized environment.
// Print field names/types and aggregate counts, never customer values or booking IDs.
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {lookup,resolveCname} from 'node:dns/promises';
const require=createRequire(fileURLToPath(new URL('../functions/package.json',import.meta.url)));
const {initializeApp,applicationDefault}=require('firebase-admin/app');
const {getFirestore}=require('firebase-admin/firestore');
const project='booking-f90a4';
const db=getFirestore(initializeApp({credential:applicationDefault(),projectId:project}));
const type=v=>v===null?'null':Array.isArray(v)?'array':v&&typeof v.toDate==='function'?'timestamp':typeof v==='string'&&/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(v)?'date-like string':typeof v;
function schema(docs){
 const fields=Object.create(null);
 for(const doc of docs)for(const [k,v] of Object.entries(doc.data())){
  const key=/^[A-Za-z_][A-Za-z0-9_]{0,79}$/.test(k)?k:'[nonstandard key redacted]';
  fields[key]??=new Set();fields[key].add(type(v));
 }
 return Object.fromEntries(Object.entries(fields).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,[...v].sort()]));
}
async function collectionSummary(name,rooms){
 const snap=await db.collection(name).limit(26).get();
 const sample=snap.docs.slice(0,25);
 const knownRoomNames=new Set(rooms.map(r=>r.name));
 const knownRoomIds=new Set(rooms.map(r=>r.id));
 return {collection:name,documentsObserved:snap.size===26?'at least 26':snap.size,sampleSize:sample.length,fields:schema(sample),matchesActiveRoomName:sample.filter(d=>knownRoomNames.has(d.get('roomName'))).length,matchesActiveRoomId:sample.filter(d=>knownRoomIds.has(d.get('roomId'))).length};
}
async function dnsSummary(host){
 const result={host};
 try{result.addresses=await lookup(host,{all:true});}catch{result.addresses='not resolved';}
 try{result.cname=await resolveCname(host);}catch{result.cname='no CNAME answer';}
 return result;
}
async function run(){
 const snap=await db.collection('rooms').where('active','==',true).limit(101).get();
 const rooms=snap.docs.map(d=>({...d.data(),id:d.id}));
 const catalog=rooms.slice(0,100).map(r=>({
  name:typeof r.name==='string'?r.name:'[missing name]',
  capacity:typeof r.capacity==='number'?r.capacity:null,
  galleryCount:[r.coverImageUrl,r.imageUrl,...(Array.isArray(r.galleryImageUrls)?r.galleryImageUrls:[]),...(Array.isArray(r.imageUrls)?r.imageUrls:[])].filter(v=>typeof v==='string'&&v.trim()).length
 }));
 const collections=await Promise.all(['bookings','pendingBookings','bookingLocks'].map(n=>collectionSummary(n,rooms)));
 const dns=await Promise.all(['xn--72c0azbgo9b4eqc.com','booking-f90a4.web.app'].map(dnsSummary));
 console.log(JSON.stringify({project,mode:'read-only; sample sizes bounded',activeRoomCount:snap.size===101?'at least 101':snap.size,catalog,collections,dns,notes:['DNS alone does not prove ownership or hosting configuration.','Collection presence and field types do not prove which documents block availability. Compare with app source and staff calendar.','No customer records, identifiers, or image URLs are included.']},null,2));
}
run().catch(e=>{console.error('Preflight failed. Verify Firebase project access and application-default credentials. Error code:',String(e?.code??'unknown'));process.exitCode=1;});
