(()=>{
const games={hg:'HeartGold',ss:'SoulSilver',fr:'FireRed',lg:'LeafGreen'};
const catalog=speciesNames.map((name,i)=>({name,id:i+1}));
const gallery=$('gallery'),sheet=$('sheet');
let filter='all',limit=60,scope=[];
const regionIds=(g,r)=>new Set(Object.values(regionalLists[g][r]||{}).flat());
const regions=Object.fromEntries(Object.keys(games).map(g=>[g,Object.fromEntries(['Johto','Kanto','Sevii'].map(r=>[r,regionIds(g,r)]))]));
function draw(){
 if(gallery.hidden)return;
 const g=$('cg').value,reg=$('cgRegion').value,gen=+$('cgGen').value;
 const active=collection(g),pool=g==='all'?Object.keys(games):[g];
 const max=g==='all'?1025:['ss','hg'].includes(g)?493:386;
 scope=catalog.filter(p=>p.id<=max&&(!gen||ends.findIndex(n=>p.id<=n)+1===gen)&&(!reg||pool.some(key=>regions[key][reg].has(p.id))));
 const n=scope.filter(p=>active.has(p.id)).length,total=scope.length;
 $('metrics').innerHTML=[[n,'Caught'],[total-n,'Missing'],[total?(100*n/total).toFixed(1)+'%':'—','Complete']].map(([v,k])=>'<div><strong>'+v+'</strong><small>'+k+'</small></div>').join('');
 $('completion').max=total||1;$('completion').value=n;
 $('scope').textContent=reg?reg+' · '+total+' species with mapped encounters in '+(games[g]||'all four games')+'.':total+' National Dex species · '+(games[g]?'Through #'+max+', including trades and events.':'Each species counts once across games.');
 const q=$('cq').value.trim().toLowerCase().replace(/^#/,'');
 const filtered=scope.filter(p=>(filter==='all'||active.has(p.id)===(filter==='caught'))&&(!q||p.name.toLowerCase().includes(q)||String(p.id).padStart(3,'0').includes(q)));
 for(const b of $('showShelf').children)b.setAttribute('aria-pressed',b.dataset.filter===filter);
 const shelf=$('shelf');shelf.replaceChildren();
 for(const p of filtered.slice(0,limit)){
  const owned=active.has(p.id),b=document.createElement('button');
  b.className='specimen'+(owned?'':' unknown');
  b.setAttribute('aria-label',p.name+(owned?', caught':', missing'));
  b.innerHTML='<small>#'+String(p.id).padStart(3,'0')+'<b>'+(owned?'✓':'')+'</b></small>';
  b.append(imageFor(p,owned),p.name);b.onclick=()=>detail(p);
  shelf.append(b);
 }
 if(!filtered.length)shelf.textContent='No matches. Try another filter.';
 $('moreCards').hidden=filtered.length<=limit;
}
function imageFor(p,owned){
 const img=document.createElement('img');img.alt='';img.loading='lazy';
 const url=base+p.id+'.png';
 spriteFallback(img,url);
 img.src=owned&&$('motion').checked?animatedSprite(p):url;
 return img;
}
function openSheet(title){
 $('heading').textContent=title;$('inside').replaceChildren();
 if(!sheet.open)sheet.showModal();
 sheet.scrollTop=0;
}
function detail(p){
 openSheet('#'+String(p.id).padStart(3,'0')+'  '+p.name);
 const body=$('inside');body.append(imageFor(p,true));
 if(caught.has(p.id))body.insertAdjacentHTML('beforeend','<p>Also saved in the original master collection.</p>');
 for(const [g,label] of Object.entries(games)){
  if(p.id>(['hg','ss'].includes(g)?493:386))continue;
  const owned=collection(g).has(p.id);
  const row=document.createElement('div');row.className='record';
  row.innerHTML='<span>'+label+'</span><button class="'+(owned?'primary':'')+'">'+(owned?'✓ Caught · undo':'Mark caught')+'</button>';
  row.querySelector('button').onclick=()=>{
   if(!recordCatch(g,p.id,!owned)){alert('Unable to save. Export a backup and check storage.');return}
   render();draw();detail(p);
  };
  body.append(row);
  if(regions[g].Johto.has(p.id)){
   const map=document.createElement('button');map.textContent='Find in '+label+' · Johto';
   map.onclick=()=>{sheet.close();window.johtoBridge.target={game:g,id:p.id};$('explorerTab').click()};
   body.append(map);
  }
 }
}
function importSave(){
 openSheet('Import from Delta');
 $('inside').innerHTML='<p>Save inside your game first. In Delta, press and hold the game, then choose Manage Save File → Export Save File and save it to Files. Choose the exact version below. Paired games share a format.</p><select aria-label="Save game" id="destination"><option value="">Choose game…</option>'+Object.entries(games).map(([g,name])=>'<option value="'+g+'">'+name+'</option>').join('')+'</select><input id="pickSave" type="file" disabled><p>Read locally on this device. Only caught flags are merged. Seen entries, save states and ROMs are excluded.</p><p id="report" role="status"></p><div id="review"></div><button id="confirmDelta" hidden class="primary"></button>';
 let revision=0;
 const input=$('pickSave'),dest=$('destination'),confirm=$('confirmDelta'),report=$('report'),review=$('review');
 function reset(){revision++;confirm.hidden=true;review.textContent='';report.textContent=''}
 dest.onchange=()=>{reset();input.value='';input.disabled=!dest.value};
 input.onchange=async()=>{
  reset();const file=input.files[0],g=dest.value,token=revision;
  if(!file||!g)return;
  try{
   if(![524288,131072].includes(file.size))throw Error('Select a raw 512 KiB DS or 128 KiB GBA battery save exported by Delta.');
   const ids=deltaCaught(await file.arrayBuffer(),g);
   if(token!==revision)return;
   const current=savedGames();
   if(!current)throw Error('Unable to read the existing collection. No changes made.');
   const existing=new Set(current[g]||[]),added=ids.filter(id=>!existing.has(id));
   report.textContent=games[g]+' · '+ids.length+' caught · '+(ids.length-added.length)+' already recorded · '+added.length+' new. Nothing will be removed.';
   review.textContent=added.map(id=>'#'+id+' '+speciesNames[id-1]).join(' · ');
   if(!added.length)return;
   confirm.hidden=false;confirm.textContent='Add '+added.length+' to '+games[g];
   confirm.onclick=()=>{
    const latest=savedGames();
    if(!latest||JSON.stringify(latest[g])!==JSON.stringify(current[g])){reset();report.textContent='Collection changed. Select your file again to review.';input.value='';return}
    const next={...latest,[g]:[...new Set([...(latest[g]||[]),...added])]};
    if(!save('dex-caught-games-v1',next)){report.textContent='Unable to save. Check device storage.';return}
    byGame=next;sheet.close();$('cg').value=g;$('cgGen').value='0';$('cgRegion').value='';$('cq').value='';filter='caught';limit=60;
    $('note').textContent='Added '+added.length+' to '+games[g]+'. Export a backup to keep a copy.';
    render();draw();
   };
  }catch(e){report.textContent=e.message}
 };
}
$('storeImages').onclick=async()=>{
 const btn=$('storeImages'),ids=scope.map(p=>p.id),out=$('note');
 if(!ids.length)return;
 if(!confirm('Save '+ids.length+' static sprites for offline use? Existing downloads are reused.'))return;
 btn.disabled=true;let ok=0,failed=0;
 try{
  const cache=await caches.open(STATIC_CACHE),queue=ids.slice();
  await Promise.all(Array.from({length:4},async()=>{
   while(queue.length){
    const url=base+queue.shift()+'.png';
    try{
     if(!await cache.match(url)){
      const res=await fetch(url,{signal:AbortSignal.timeout(15000)});
      if(!res.ok||!res.headers.get('content-type')?.startsWith('image/'))throw Error();
      await cache.put(url,res);
     }
     ok++;
    }catch{failed++}
    out.textContent=ok+' / '+ids.length+' saved offline · '+failed+' failed';
   }
  }));
 }catch{out.textContent='Offline storage unavailable.'}finally{btn.disabled=false}
};
for(let i=1;i<=9;i++)$('cgGen').add(new Option('Gen '+i,i));
for(const id of ['cg','cgGen','cgRegion','motion','cq'])$(id).oninput=()=>{limit=60;draw()};
$('moreCards').onclick=()=>{limit+=60;draw()};
$('showShelf').onclick=e=>{if(e.target.dataset.filter){filter=e.target.dataset.filter;limit=60;draw()}};
$('dismiss').onclick=()=>sheet.close();
$('delta').onclick=importSave;
$('backupGallery').onclick=()=>{if(data.length===1025)$('export').click();else $('note').textContent='Wait for the catalogue to load before exporting.'};
$('collectionTab').onclick=()=>{
 $('mapView').hidden=$('dexView').hidden=true;gallery.hidden=false;
 for(const id of ['mapTab','dexTab'])$(id).setAttribute('aria-pressed','false');
 $('collectionTab').setAttribute('aria-pressed','true');draw();
};
shell.addEventListener('close',draw);
window.addEventListener('storage',draw);
if(location.hash==='#collection')$('collectionTab').click();
})();
