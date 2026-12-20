// Read only the Pokédex flags in Delta's raw battery saves.
// Layouts: pret/pokeheartgold include/save.h and src/pokedex.c,
// pret/pokefirered include/global.h, PKHeX SAV4HGSS and SAV3.
function deltaCaught(buffer,game){
 const ds=game==='hg'||game==='ss';
 if(!['hg','ss','fr','lg'].includes(game)||buffer.byteLength!==(ds?524288:131072))
  throw Error('Choose the correct game and export its in-game battery save from Delta. Save states and ROMs cannot be used.');
 const bytes=new Uint8Array(buffer),view=new DataView(buffer);
 const u16=p=>view.getUint16(p,true),u32=p=>view.getUint32(p,true);
 const valid=[];
 for(const base of ds?[0,0x40000]:[0,0xe000]){
  if(ds){
   const f=base+0xf618;
   if(u32(base+0x12b8)!==0xbeefcafe||u32(f+4)!==0xf628||u32(f+8)!==0x20060623||u16(f+12)!==0)continue;
   let crc=65535;
   for(let p=base;p<f;p++){
    crc^=bytes[p]<<8;
    for(let i=0;i<8;i++)crc=((crc<<1)^((crc&32768)?0x1021:0))&65535;
   }
   if(crc===u16(f+14))valid.push({start:base+0x12bc,counter:u32(f)});
  }else{
   const sections=new Set(),counters=new Set();
   let first;
   for(let p=base;p<base+0xe000;p+=4096){
    const id=u16(p+0xff4);
    if(id>13||u32(p+0xff8)!==0x08012025)break;
    sections.add(id);counters.add(u32(p+0xffc));
    if(!id)first=p;
   }
   if(sections.size!==14||counters.size!==1||u32(first+0xac)!==1)continue;
   let sum=0;
   for(let p=first;p<first+0xf24;p+=4)sum=(sum+u32(p))>>>0;
   if(((sum+(sum>>>16))&65535)===u16(first+0xff6))valid.push({start:first+0x28,counter:u32(first+0xffc)});
  }
 }
 if(!valid.length)throw Error('No valid Pokédex block found. Save inside the game, then export again from Delta.');
 const {start}=valid.reduce((a,b)=>((b.counter-a.counter)|0)>0?b:a);
 const ids=[];
 for(let bit=0;bit<(ds?493:386);bit++){
  const pos=start+(bit>>3),mask=1<<(bit&7);
  if(bytes[pos]&mask){
   if(!(bytes[pos+(ds?64:52)]&mask))throw Error('Caught and seen flags disagree. No changes made.');
   ids.push(bit+1);
  }
 }
 return ids;
}
