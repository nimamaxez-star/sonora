const DB_NAME='sonora-db', DB_VERSION=1, STORE='tracks';
const $=id=>document.getElementById(id);
const audio=$('audio');
let db, tracks=[], playlists=[], currentId=null, currentView='home', queue=[], queueIndex=-1, shuffle=false, repeat=false, activeFilter='all', toastTimer;
const fmt=n=>new Intl.NumberFormat('fa-IR').format(n||0);
const time=s=>{if(!Number.isFinite(s))return '0:00';return `${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}`};
const uid=()=>crypto.randomUUID?crypto.randomUUID():`${Date.now()}-${Math.random()}`;
function openDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open(DB_NAME,DB_VERSION);req.onupgradeneeded=()=>{const d=req.result;if(!d.objectStoreNames.contains(STORE)){const s=d.createObjectStore(STORE,{keyPath:'id'});s.createIndex('addedAt','addedAt')}};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
function tx(mode='readonly'){return db.transaction(STORE,mode).objectStore(STORE)}
function getAll(){return new Promise((resolve,reject)=>{const r=tx().getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
function saveTrack(t){return new Promise((resolve,reject)=>{const r=tx('readwrite').put(t);r.onsuccess=resolve;r.onerror=()=>reject(r.error)})}
function removeTrack(id){return new Promise((resolve,reject)=>{const r=tx('readwrite').delete(id);r.onsuccess=resolve;r.onerror=()=>reject(r.error)})}
function showToast(msg){const el=$('toast');el.textContent=msg;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2500)}
function escapeHTML(s=''){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function cover(t,cls='track-cover'){return `<div class="${cls}"><span>♫</span></div>`}
function currentTrack(){return tracks.find(t=>t.id===currentId)}
function trackRow(t,i){return `<div class="track-row" data-id="${t.id}"><span class="track-number">${fmt(i+1)}</span>${cover(t)}<div class="track-name"><b>${escapeHTML(t.title)}</b><small>${escapeHTML(t.album||'تک‌آهنگ')}</small></div><div class="track-artist">${escapeHTML(t.artist||'هنرمند ناشناس')}</div><span class="track-plays">${fmt(t.plays||0)} پخش</span><span class="track-duration">${time(t.duration)}</span><div class="track-actions"><button data-action="play" title="پخش">▶</button><button data-action="favorite" title="موردعلاقه">${t.favorite?'♥':'♡'}</button><button data-action="edit" title="ویرایش">⋯</button></div></div>`}
function empty(msg='هنوز آهنگی اینجا نیست.'){return `<div class="empty-state"><strong>این قفسه هنوز خالی است</strong>${msg}<br><br><button class="outline-button" id="empty-upload">＋ افزودن موسیقی</button></div>`}
function renderList(id,list){$(id).innerHTML=list.length?list.map(trackRow).join(''):empty();const b=$(id).querySelector('#empty-upload');if(b)b.onclick=()=> $('file-input').click()}
function renderHome(){
 const total=tracks.length, plays=tracks.reduce((a,t)=>a+(t.plays||0),0), seconds=tracks.reduce((a,t)=>a+(t.listened||0),0), favs=tracks.filter(t=>t.favorite).length;
 $('stat-tracks').textContent=fmt(total);$('stat-time').textContent=fmt(Math.round(seconds/60))+' دقیقه';$('stat-favs').textContent=fmt(favs);$('stat-plays').textContent=fmt(plays);
 $('nav-count').textContent=fmt(total);
 const top=[...tracks].sort((a,b)=>(b.plays||0)-(a.plays||0)).slice(0,5);
 renderList('top-tracks',top);
 $('recent-added').innerHTML=tracks.slice().sort((a,b)=>b.addedAt-a.addedAt).slice(0,3).map(t=>`<div class="mini-card" data-play="${t.id}"><div class="mini-cover">♫</div><b>${escapeHTML(t.title)}</b><small>${escapeHTML(t.artist||'هنرمند ناشناس')}</small></div>`).join('')||empty('اولین آهنگت را به SONORA اضافه کن.');
 const best=top[0];$('insight-title').textContent=best&&best.plays?'«'+best.title+'» در صدر انتخاب‌های توست.':'داستان موسیقی تو از اینجا شروع می‌شود.';
 $('insight-text').textContent=best&&best.plays?`تا الان ${fmt(best.plays)} بار این آهنگ را پخش کرده‌ای. هرچه بیشتر گوش بدهی، تصویر دقیق‌تری از سلیقه‌ات ساخته می‌شود.`:'چند آهنگ اضافه کن و به آن‌ها گوش بده؛ SONORA کم‌کم الگوی شنیدنت را به تو نشان می‌دهد.';
}
function renderLibrary(){let list=[...tracks],q=$('search').value.trim().toLowerCase();if(q)list=list.filter(t=>[t.title,t.artist,t.album,t.genre,t.mood].join(' ').toLowerCase().includes(q));if(activeFilter==='favorites')list=list.filter(t=>t.favorite);if(activeFilter==='most')list.sort((a,b)=>(b.plays||0)-(a.plays||0));else{const s=$('sort-select').value;if(s==='newest')list.sort((a,b)=>b.addedAt-a.addedAt);if(s==='plays')list.sort((a,b)=>(b.plays||0)-(a.plays||0));if(s==='title')list.sort((a,b)=>a.title.localeCompare(b.title));if(s==='artist')list.sort((a,b)=>(a.artist||'').localeCompare(b.artist||''))}renderList('library-list',list)}
function renderFavorites(){renderList('favorites-list',tracks.filter(t=>t.favorite))}
function renderRecent(){renderList('recent-list',tracks.filter(t=>t.lastPlayed).sort((a,b)=>b.lastPlayed-a.lastPlayed))}
function renderPlaylists(){$('playlist-grid').innerHTML=playlists.length?playlists.map(p=>`<article class="playlist-card" data-playlist="${p.id}"><div class="playlist-art">♫</div><b>${escapeHTML(p.name)}</b><small>${escapeHTML(p.desc||'مجموعه شخصی')} · ${fmt(p.ids.length)} آهنگ</small></article>`).join(''):empty('برای هر حال‌وهوا یک پلی‌لیست بساز.')}
function renderStats(){const plays=tracks.reduce((a,t)=>a+(t.plays||0),0),secs=tracks.reduce((a,t)=>a+(t.listened||0),0);$('report-plays').textContent=fmt(plays);$('report-time').textContent=fmt(Math.round(secs/60))+' دقیقه';const top=[...tracks].sort((a,b)=>(b.plays||0)-(a.plays||0)).slice(0,7);$('report-top').innerHTML=top.length?top.map((t,i)=>`<div class="report-line"><span>${fmt(i+1)}. ${escapeHTML(t.title)}</span><span>${fmt(t.plays||0)} پخش</span></div>`).join(''):'<p class="muted-note">هنوز داده‌ای برای تحلیل وجود ندارد.</p>';const genres={};tracks.forEach(t=>{const g=t.genre||'بدون دسته‌بندی';genres[g]=(genres[g]||0)+1});const entries=Object.entries(genres).sort((a,b)=>b[1]-a[1]);$('report-genres').innerHTML=entries.length?entries.map(([g,n])=>`<div class="genre-bar"><div class="genre-top"><span>${escapeHTML(g)}</span><span>${fmt(n)} آهنگ</span></div><div class="bar-track"><div class="bar-fill" style="width:${n/tracks.length*100}%"></div></div></div>`).join(''):'<p class="muted-note">با ثبت سبک آهنگ‌ها، این نمودار شکل می‌گیرد.</p>'}
function renderAll(){renderHome();renderLibrary();renderFavorites();renderRecent();renderPlaylists();renderStats();updatePlayer()}
function navigate(view){currentView=view;document.querySelectorAll('.view').forEach(v=>v.classList.toggle('active',v.id===`view-${view}`));document.querySelectorAll('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.view===view));$('page-name').textContent=({home:'خانه',library:'همه آهنگ‌ها',favorites:'موردعلاقه‌ها',playlists:'پلی‌لیست‌ها',recent:'اخیراً پخش‌شده',stats:'گزارش شنیدن'})[view]||'کتابخانه';$('sidebar').classList.remove('open')}
function updatePlayer(){const t=currentTrack();if(!t){$('player-title').textContent='هنوز آهنگی پخش نشده';$('player-artist').textContent='یک آهنگ از کتابخانه انتخاب کن';$('player-fav').textContent='♡';return}$('player-title').textContent=t.title;$('player-artist').textContent=t.artist||'هنرمند ناشناس';$('player-fav').textContent=t.favorite?'♥':'♡';$('player-fav').classList.toggle('liked',!!t.favorite)}
function loadTrack(t,autoplay=true){if(!t)return;currentId=t.id;audio.src=URL.createObjectURL(t.blob);audio.load();updatePlayer();if(autoplay)audio.play().catch(()=>showToast('برای پخش، یک بار دکمه پخش را لمس کن.'));queue=queue.length?queue:tracks.map(x=>x.id);queueIndex=queue.indexOf(t.id);document.querySelectorAll('.track-row').forEach(r=>r.classList.toggle('playing',r.dataset.id===t.id))}
async function recordPlay(t){t.plays=(t.plays||0)+1;t.lastPlayed=Date.now();await saveTrack(t);tracks=await getAll();renderAll()}
async function toggleFavorite(id){const t=tracks.find(x=>x.id===id);if(!t)return;t.favorite=!t.favorite;await saveTrack(t);tracks=await getAll();renderAll();showToast(t.favorite?'به موردعلاقه‌ها اضافه شد':'از موردعلاقه‌ها حذف شد')}
function openEdit(t){$('edit-id').value=t?.id||'';$('track-title').value=t?.title||'';$('track-artist').value=t?.artist||'';$('track-album').value=t?.album||'';$('track-genre').value=t?.genre||'';$('track-mood').value=t?.mood||'';$('track-dialog').showModal()}
async function handleFiles(files){for(const file of files){if(!file.type.startsWith('audio/')&&!/\.(mp3|m4a|wav|ogg|flac|aac)$/i.test(file.name))continue;const t={id:uid(),title:file.name.replace(/\.[^.]+$/,''),artist:'',album:'',genre:'',mood:'',duration:0,plays:0,listened:0,favorite:false,addedAt:Date.now(),blob:file};await saveTrack(t);const temp=new Audio();temp.src=URL.createObjectURL(file);temp.addEventListener('loadedmetadata',async()=>{t.duration=Number.isFinite(temp.duration)?temp.duration:0;await saveTrack(t);tracks=await getAll();renderAll()},{once:true})}tracks=await getAll();renderAll();showToast(`${fmt(files.length)} فایل به کتابخانه اضافه شد.`);if(files.length===1){const t=tracks.slice().sort((a,b)=>b.addedAt-a.addedAt)[0];openEdit(t)}}
function nextTrack(){if(!queue.length)queue=tracks.map(t=>t.id);if(!queue.length)return;let idx=queueIndex;if(shuffle)idx=Math.floor(Math.random()*queue.length);else idx=(idx+1)%queue.length;queueIndex=idx;loadTrack(tracks.find(t=>t.id===queue[idx]))}
function previousTrack(){if(!queue.length)return;queueIndex=(queueIndex-1+queue.length)%queue.length;loadTrack(tracks.find(t=>t.id===queue[queueIndex]))}
document.addEventListener('click',async e=>{
 const nav=e.target.closest('[data-view]');if(nav){navigate(nav.dataset.view);return}
 const go=e.target.closest('[data-goto]');if(go){navigate(go.dataset.goto);return}
 const mood=e.target.closest('[data-mood]');if(mood){navigate('library');$('search').value=mood.dataset.mood;renderLibrary();return}
 const row=e.target.closest('.track-row');if(row){const t=tracks.find(x=>x.id===row.dataset.id);const action=e.target.closest('[data-action]')?.dataset.action;if(action==='favorite')return toggleFavorite(t.id);if(action==='edit')return openEdit(t);return loadTrack(t)}
 const mini=e.target.closest('[data-play]');if(mini){loadTrack(tracks.find(t=>t.id===mini.dataset.play));return}
 const pc=e.target.closest('[data-playlist]');if(pc){const p=playlists.find(x=>x.id===pc.dataset.playlist);const chosen=p.ids.map(id=>tracks.find(t=>t.id===id)).filter(Boolean);if(chosen.length){queue=chosen.map(t=>t.id);queueIndex=0;loadTrack(chosen[0])}else showToast('این پلی‌لیست هنوز آهنگی ندارد.')}
});
$('upload-trigger').onclick=$('hero-upload').onclick=()=>$('file-input').click();
$('file-input').onchange=e=>{handleFiles([...e.target.files]);e.target.value=''};
$('search').oninput=()=>{if(currentView!=='library')navigate('library');renderLibrary()};
$('sort-select').onchange=renderLibrary;
document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{activeFilter=b.dataset.filter;document.querySelectorAll('[data-filter]').forEach(x=>x.classList.toggle('active',x===b));renderLibrary()});
$('track-form').addEventListener('submit',async e=>{e.preventDefault();const id=$('edit-id').value,t=tracks.find(x=>x.id===id);if(!t)return;$('save-track').disabled=true;t.title=$('track-title').value.trim();t.artist=$('track-artist').value.trim();t.album=$('track-album').value.trim();t.genre=$('track-genre').value.trim();t.mood=$('track-mood').value;await saveTrack(t);tracks=await getAll();$('track-dialog').close();$('save-track').disabled=false;renderAll();showToast('اطلاعات آهنگ ذخیره شد.')});
$('create-playlist').onclick=()=>$('playlist-dialog').showModal();
$('playlist-form').addEventListener('submit',e=>{e.preventDefault();const name=$('playlist-name').value.trim();if(!name)return;playlists.push({id:uid(),name,desc:$('playlist-desc').value.trim(),ids:[]});localStorage.setItem('sonora-playlists',JSON.stringify(playlists));$('playlist-dialog').close();$('playlist-name').value='';$('playlist-desc').value='';renderPlaylists();showToast('پلی‌لیست ساخته شد.')});
$('play-pause').onclick=()=>{if(!currentTrack()){if(tracks.length)loadTrack(tracks[0]);else showToast('اول یک آهنگ اضافه کن.');return}if(audio.paused)audio.play();else audio.pause()};
audio.onplay=()=>$('play-pause').textContent='Ⅱ';audio.onpause=()=>$('play-pause').textContent='▶';
audio.ontimeupdate=()=>{if(!Number.isFinite(audio.duration))return;$('progress').value=audio.currentTime/audio.duration*100;$('current-time').textContent=time(audio.currentTime);$('duration').textContent=time(audio.duration)};
$('progress').oninput=e=>{if(Number.isFinite(audio.duration))audio.currentTime=audio.duration*e.target.value/100};
$('volume').oninput=e=>audio.volume=Number(e.target.value);
$('next').onclick=nextTrack;$('previous').onclick=previousTrack;audio.onended=()=>{if(repeat){audio.currentTime=0;audio.play()}else nextTrack()};
$('shuffle').onclick=()=>{shuffle=!shuffle;$('shuffle').style.color=shuffle?'var(--gold2)':'';showToast(shuffle?'پخش تصادفی روشن شد':'پخش تصادفی خاموش شد')};
$('repeat').onclick=()=>{repeat=!repeat;$('repeat').style.color=repeat?'var(--gold2)':'';showToast(repeat?'تکرار آهنگ روشن شد':'تکرار آهنگ خاموش شد')};
$('player-fav').onclick=()=>currentId&&toggleFavorite(currentId);
audio.addEventListener('play',async()=>{const t=currentTrack();if(t){await recordPlay(t)}});
let lastTick=0;audio.addEventListener('timeupdate',async()=>{const t=currentTrack();if(t&&Math.floor(audio.currentTime)>lastTick){lastTick=Math.floor(audio.currentTime);if(lastTick%10===0){t.listened=(t.listened||0)+10;await saveTrack(t)}}});
audio.addEventListener('loadedmetadata',()=>{lastTick=0;$('duration').textContent=time(audio.duration)});
$('theme-toggle').onclick=()=>{document.body.classList.toggle('light');localStorage.setItem('sonora-light',document.body.classList.contains('light'))};
$('menu-toggle').onclick=()=>$('sidebar').classList.toggle('open');
$('queue-button').onclick=()=>{const list=queue.length?queue.map(id=>tracks.find(t=>t.id===id)).filter(Boolean):tracks;$('queue-list').innerHTML=list.length?list.map(trackRow).join(''):empty();$('queue-dialog').showModal()};
$('queue-close').onclick=()=>$('queue-dialog').close();
async function init(){try{db=await openDB();tracks=await getAll();playlists=JSON.parse(localStorage.getItem('sonora-playlists')||'[]');if(localStorage.getItem('sonora-light')==='true')document.body.classList.add('light');renderAll();if('serviceWorker'in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('./sw.js').catch(()=>{});}catch(err){console.error(err);showToast('ذخیره‌سازی مرورگر در دسترس نیست.')}}init();
