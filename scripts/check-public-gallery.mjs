// Public gallery smoke check: fetch only a byte range, do not log the object-specific image URLs.
import fs from 'node:fs/promises';
import vm from 'node:vm';
const source=await fs.readFile(new URL('../public-room-fallback.js',import.meta.url),'utf8');
const ctx={};vm.runInNewContext(source.replace(/export const /g,'var '),ctx);
let failures=0;
for(const room of ctx.FALLBACK_ROOMS){
 const remote=room.galleryImageUrls.filter(p=>p.startsWith('https://'));let ok=0;
 for(let i=0;i<remote.length;i+=4){
  await Promise.all(remote.slice(i,i+4).map(async(p)=>{
   try{
    const res=await fetch(p,{headers:{Range:'bytes=0-0'},signal:AbortSignal.timeout(15000)});
    const valid=res.ok&&/^image\//i.test(res.headers.get('content-type')||'');
    if(res.body)await res.body.cancel().catch(()=>{});
    if(valid)ok++;else console.log(room.name+' image HTTP '+res.status);
   }catch{console.log(room.name+' image request failed')}
  }));
 }
 const local=room.galleryImageUrls.length-remote.length;
 console.log(room.name+': '+ok+'/'+remote.length+' remote images, '+local+' local images');
 if(ok!==remote.length)failures++;
}
if(failures)process.exitCode=1;
