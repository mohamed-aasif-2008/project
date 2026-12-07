/* =====================================================================
   CodeQuest · core UI (sound, shell, profile, login, effects)
   Needs: api.js (loaded before this file)
   ===================================================================== */
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const AV=['🥷','🧙‍♂️','🦸','🤖','🐉','🦊','👾','🧑‍🚀','🦅','🐺','👑','🧛'];
const NAV={
admin:[['admin','🏰','Base'],['teachers','🎓','Mentors'],['students','⚔','Players'],['classrooms','🛡','Squads'],['reports','📊','Stats']],
teacher:[['teacher','🏰','Base'],['classrooms','🛡','Squads'],['assignments','📜','Missions'],['submissions','✅','Reviews'],['reports','📊','Stats']],
student:[['student','🏠','Lobby'],['assignments','📜','Missions'],['interview','💼','Interview'],['leaderboard','🏆','Rank'],['profile','🎁','Rewards']]};
const HOME={admin:'admin',teacher:'teacher',student:'student'};
let ME=null,role='student',PAGES={};
/* ---------- SOUND ---------- */
let AC,muted=localStorage.cq_mute==='1',bgm;
function ctx(){try{AC=AC||new(window.AudioContext||webkitAudioContext)();if(AC.state==='suspended')AC.resume()}catch(e){}return AC}
function tone(f,t=0,d=.15,type='square',v=.05,to){if(muted)return;const a=ctx();if(!a)return;const o=a.createOscillator(),g=a.createGain(),n=a.currentTime+t;o.type=type;o.frequency.setValueAtTime(f,n);if(to)o.frequency.exponentialRampToValueAtTime(to,n+d);g.gain.setValueAtTime(v,n);g.gain.exponentialRampToValueAtTime(.001,n+d);o.connect(g);g.connect(a.destination);o.start(n);o.stop(n+d)}
function whoosh(){if(muted)return;const a=ctx();if(!a)return;const b=a.createBuffer(1,a.sampleRate*1.2,a.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;const s=a.createBufferSource(),f=a.createBiquadFilter(),g=a.createGain();s.buffer=b;f.type='bandpass';f.frequency.setValueAtTime(200,a.currentTime);f.frequency.exponentialRampToValueAtTime(4000,a.currentTime+1);g.gain.setValueAtTime(.001,a.currentTime);g.gain.linearRampToValueAtTime(.18,a.currentTime+.6);g.gain.linearRampToValueAtTime(.001,a.currentTime+1.2);s.connect(f);f.connect(g);g.connect(a.destination);s.start()}
const sfx={
click:()=>tone(620,0,.07,'square',.04),
select:()=>{tone(500,0,.06);tone(800,.06,.08)},
start:()=>{whoosh();tone(70,.5,.7,'sine',.2,30);[262,330,392,523,659].forEach((f,i)=>tone(f,.55+i*.09,.35,'sawtooth',.05));[523,659,784].forEach(f=>tone(f,1.05,.9,'triangle',.06))},
win:()=>[523,659,784,1047,1319].forEach((f,i)=>tone(f,i*.08,.3,'square',.05)),
error:()=>{tone(200,0,.2,'sawtooth',.05);tone(140,.12,.25,'sawtooth',.05)},
logo:()=>{tone(150,0,1.2,'sawtooth',.05,900);tone(75,.2,1,'sine',.14,35);[523,659,784,1047].forEach((f,i)=>tone(f,.9+i*.12,.55,'triangle',.05));tone(1568,1.5,1,'sine',.04)},
ready:()=>[784,988,1175].forEach((f,i)=>tone(f,i*.1,.35,'triangle',.06)),
cheer:()=>{[523,659,784,1047,1319,1568].forEach((f,i)=>tone(f,i*.07,.3,'square',.04));for(let i=0;i<10;i++)tone(1800+Math.random()*2000,.4+i*.07,.08,'sine',.02)}};
function beep(f=660,d=.12){tone(f,0,d)}
function startBgm(){if(bgm||muted)return;const n=[262,330,392,330,294,349,440,349,262,330,392,523,494,392,330,294];let i=0;bgm=setInterval(()=>{if(muted)return;tone(n[i%16]/2,0,.2,'triangle',.025);if(i%2==0)tone(n[i%16],0,.1,'square',.008);i++},240)}
function setMute(m){muted=m;localStorage.cq_mute=m?'1':'0';if(!m){startBgm()}document.querySelectorAll('.mute-btn').forEach(b=>b.textContent=m?'🔇':'🔊')}
function toggleMute(){setMute(!muted);if(!muted)sfx.select()}

/* ---------- UI helpers ---------- */
function toast(m,bad){const t=document.createElement('div');t.className='toast';if(bad)t.style.cssText='border-color:var(--mag);color:var(--mag)';t.textContent=m;document.body.appendChild(t);setTimeout(()=>t.remove(),3200)}
function fail(e){toast(e.message||String(e),true);sfx.error()}
function flash(){const f=document.createElement('div');f.className='flash';document.body.appendChild(f);setTimeout(()=>f.remove(),600)}
function xpPop(n){const e=document.createElement('div');e.className='xp-pop';e.textContent='+'+n+' XP';document.body.appendChild(e);setTimeout(()=>e.remove(),1500);sfx.win();flash();confetti(90,2800)}
function setUser(u){if(!u)return;ME=u;paintXp()}
function paintXp(){
 if(!ME)return;
 document.querySelectorAll('.hud-xp,.xp-total').forEach(x=>x.textContent=ME.xp.toLocaleString());
 document.querySelectorAll('.hud-streak').forEach(x=>x.textContent=ME.streak);
 document.querySelectorAll('.xp-text').forEach(x=>x.textContent=ME.xp.toLocaleString()+' / '+ME.next_total.toLocaleString()+' XP');
 document.querySelectorAll('.xp-bar').forEach(x=>x.style.width=ME.pct+'%');
 document.querySelectorAll('.lvl-badge').forEach(x=>x.textContent=ME.level);
}
function fmtDate(d){if(!d)return '—';const x=new Date(String(d).replace(' ','T'));return isNaN(x)?d:x.toLocaleDateString(undefined,{day:'numeric',month:'short'})+(String(d).length>10?', '+x.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):'')}
function filterRows(){const q=$('#search').value.toLowerCase();document.querySelectorAll('[data-search]').forEach(r=>r.style.display=r.textContent.toLowerCase().includes(q)?'':'none')}
const debounce=(f,ms=300)=>{let t;return(...a)=>{clearTimeout(t);t=setTimeout(()=>f(...a),ms)}};
function copyText(t){navigator.clipboard?.writeText(t).then(()=>toast('Copied')).catch(()=>{})}
function downloadText(name,text,type='text/csv;charset=utf-8'){const b=new Blob(['\ufeff'+text],{type});const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),500)}

/* ---------- modal + form helpers ---------- */
function openModal(html,{wide=false,locked=false}={}){
 closeModal(true);
 const m=document.createElement('div');m.className='modal';
 if(!locked)m.onclick=e=>{if(e.target===m)closeModal()};
 m.innerHTML=`<div class="sheet ${wide?'wide':''}">${locked?'':'<button class="x" onclick="closeModal()">✕</button>'}${html}</div>`;
 document.body.appendChild(m);return m;
}
function closeModal(silent){const m=$('.modal');m&&m.remove();if(!silent)sfx.click()}
/** Generic form. fields:[{name,label,type,options,value,placeholder,req,hint}] type: text|password|number|date|textarea|select|checks */
function formModal({title,fields,submit='Save',onSubmit,note=''}){
 const f=fields.map(x=>{
  const v=x.value??'',id='f_'+x.name,r=x.req?' required':'';
  let inp='';
  if(x.type==='textarea')inp=`<textarea id="${id}" name="${x.name}" rows="${x.rows||4}" placeholder="${esc(x.placeholder||'')}"${r}>${esc(v)}</textarea>`;
  else if(x.type==='select')inp=`<select id="${id}" name="${x.name}"${r}>${x.options.map(o=>`<option value="${esc(o[0])}" ${String(o[0])===String(v)?'selected':''}>${esc(o[1])}</option>`).join('')}</select>`;
  else if(x.type==='checks')inp=`<div class="checks" data-name="${x.name}">${x.options.length?x.options.map(o=>`<label><input type="checkbox" value="${esc(o[0])}" ${(v||[]).map(String).includes(String(o[0]))?'checked':''}> ${esc(o[1])}</label>`).join(''):'<span class="muted small">Nothing to choose yet</span>'}</div>`;
  else inp=`<input id="${id}" name="${x.name}" type="${x.type||'text'}" value="${esc(v)}" placeholder="${esc(x.placeholder||'')}"${r} ${x.type==='number'?'min="0"':''} autocomplete="off">`;
  return `<div class="field"><label>${esc(x.label)}${x.req?' *':''}</label>${inp}${x.hint?`<div class="muted small">${esc(x.hint)}</div>`:''}</div>`}).join('');
 const m=openModal(`<h2>${esc(title)}</h2>${note?`<p class="muted small">${note}</p>`:''}<form id="fm" novalidate>${f}<div class="err" id="fm-err"></div><button class="btn" style="width:100%;margin-top:12px" id="fm-btn">${esc(submit)}</button></form>`);
 const form=m.querySelector('#fm');
 form.onsubmit=async e=>{
  e.preventDefault();const d={};
  for(const x of fields){
   if(x.type==='checks')d[x.name]=[...form.querySelectorAll(`[data-name="${x.name}"] input:checked`)].map(i=>i.value);
   else{const el=form.elements[x.name];d[x.name]=x.type==='number'?(el.value===''?'':+el.value):el.value.trim?el.value.trim():el.value}
   if(x.req&&(d[x.name]===''||d[x.name]==null)){m.querySelector('#fm-err').textContent=x.label+' is required';return}
  }
  const b=m.querySelector('#fm-btn');b.disabled=true;b.textContent='Saving...';
  try{await onSubmit(d)}catch(err){m.querySelector('#fm-err').textContent=err.message;b.disabled=false;b.textContent=submit;sfx.error()}
 };
 setTimeout(()=>form.querySelector('input,select,textarea')?.focus(),50);
 return m;
}
function showSecret(title,lines){
 openModal(`<h2>${esc(title)}</h2><div class="secret">${lines.map(l=>`<div><span class="muted small">${esc(l[0])}</span><b>${esc(l[1])}</b></div>`).join('')}</div>
 <p class="muted small" style="margin-top:10px">Share this with the user now. It is shown only once. They must change it at first login.</p>
 <button class="btn" style="width:100%;margin-top:12px" onclick="copyText('${lines.map(l=>l[0]+': '+l[1]).join(' | ').replace(/'/g,'')}')">📋 Copy</button>`);
}
async function confirmBox(msg){return new Promise(res=>{
 const m=openModal(`<h2>Are you sure?</h2><p>${esc(msg)}</p><div class="btnrow" style="margin-top:16px"><button class="btn" id="cb-y">Yes</button><button class="btn secondary" id="cb-n">Cancel</button></div>`);
 m.querySelector('#cb-y').onclick=()=>{closeModal(true);res(true)};m.querySelector('#cb-n').onclick=()=>{closeModal(true);res(false)};m.onclick=e=>{if(e.target===m){closeModal(true);res(false)}}})}

/* ---------- avatar ---------- */
function avHTML(){const p=localStorage['cq_photo_'+(ME?.id)];return p?`<img src="${p}" alt="">`:`<span>${AV[ME?.avatar||0]}</span>`}
function refreshAv(){document.querySelectorAll('[data-av]').forEach(e=>e.innerHTML=avHTML())}
async function setAv(i){try{await API.post('auth/avatar',{avatar:i});ME.avatar=i;localStorage.removeItem('cq_photo_'+ME.id);refreshAv();markAv();sfx.select()}catch(e){fail(e)}}
function markAv(){const cur=localStorage['cq_photo_'+ME.id]?-1:ME.avatar;document.querySelectorAll('.av-grid button').forEach((b,i)=>b.classList.toggle('sel',i===cur))}
function upPhoto(inp){const f=inp.files[0];if(!f)return;if(f.size>400000){toast('Photo must be under 400 KB',true);return}const r=new FileReader();r.onload=()=>{try{localStorage['cq_photo_'+ME.id]=r.result}catch(e){toast('Image too big',true);return}refreshAv();markAv();sfx.win()};r.readAsDataURL(f)}

/* ---------- profile / password ---------- */
async function openProfile(){
 sfx.select();let st=null;
 if(ME.role==='student'){try{st=await API.get('student/profile')}catch(e){}}
 const stats=ME.role==='student'?[['Solved',st?st.solved:'–'],['Streak','🔥 '+ME.streak],['Best streak',ME.best_streak],['XP',ME.xp.toLocaleString()]]:[['Role',ME.role.toUpperCase()],['Username',ME.username],['Dept',ME.department||'—']];
 openModal(`<div class="pf-top"><div class="av-big lvlring"><div class="avface" data-av></div></div><div><h2>${esc(ME.name)}</h2><div class="muted small">${esc([ME.reg_no,ME.classroom,ME.department].filter(Boolean).join(' · ')||ME.username)}</div>${ME.role==='student'?`<div class="rankbadge">◆ ${esc(ME.rank)}</div>`:`<div class="rankbadge">◆ ${ME.role.toUpperCase()}</div>`}</div></div>
 ${ME.role==='student'?`<div style="display:flex;justify-content:space-between;margin-top:14px"><strong>LV ${ME.level} · ${esc(ME.title)}</strong><span class="muted small xp-text"></span></div><div class="progress"><span class="xp-bar" style="width:${ME.pct}%"></span></div>`:''}
 <div class="pf-stats">${stats.map(([a,b])=>`<div><b>${esc(b)}</b><span>${esc(a)}</span></div>`).join('')}</div>
 <div class="eyebrow" style="margin:14px 0 8px">CHOOSE YOUR AVATAR</div><div class="av-grid" id="av-grid">${AV.map((a,i)=>`<button onclick="setAv(${i})">${a}</button>`).join('')}</div>
 <label class="btn secondary" style="margin-top:12px;display:block;text-align:center;cursor:pointer">📷 Use my photo (this device)<input type="file" accept="image/*" hidden onchange="upPhoto(this)"></label>
 <div class="btnrow" style="margin-top:12px">${ME.role==='student'?'<a class="btn" style="flex:1;text-align:center" href="profile.html">Rewards</a>':''}<button class="btn secondary" style="flex:1" onclick="changePassword()">🔑 Password</button><button class="btn secondary" style="flex:1" onclick="logout()">Logout</button></div>`);
 refreshAv();markAv();paintXp();
}
function changePassword(forced=false){
 const m=formModal({title:forced?'Set your new password':'Change password',note:forced?'For safety, please choose your own password before continuing.':'',submit:'Update password',
  fields:[{name:'old_password',label:'Current password',type:'password',req:1},{name:'new_password',label:'New password (min 8 characters)',type:'password',req:1},{name:'again',label:'Repeat new password',type:'password',req:1}],
  onSubmit:async d=>{if(d.new_password!==d.again)throw new Error('Passwords do not match');await API.post('auth/change_password',d);ME.must_change_password=false;closeModal(true);toast('Password updated ✔');sfx.win()}});
 if(forced){m.onclick=null;m.querySelector('.x')?.remove()}
}
async function logout(){try{await API.post('auth/logout')}catch(e){}sessionStorage.clear();location.href='index.html'}
/* ---------- logo ---------- */
const LOGO=`<svg class="logo-svg" viewBox="0 0 140 150"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe27a"/><stop offset=".5" stop-color="#ff9a1a"/><stop offset="1" stop-color="#ff2e5a"/></linearGradient><linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#19e3ff"/></linearGradient></defs>
<g stroke-linecap="round"><path d="M18 22 122 126M122 22 18 126" stroke="url(#b)" stroke-width="9"/><path d="M14 38 38 14M126 38 102 14M14 112 38 136M126 112 102 136" stroke="#ff9a1a" stroke-width="7"/></g>
<path d="M70 12 122 30V74C122 108 98 130 70 144 42 130 18 108 18 74V30Z" fill="#120a2e" stroke="url(#g)" stroke-width="7" stroke-linejoin="round"/><path d="M70 24 110 38V74C110 100 92 118 70 130 48 118 30 100 30 74V38Z" fill="#1f1250" stroke="#19e3ff" stroke-width="2"/>
<path d="M44 16 52 0 70 12 88 0 96 16Z" fill="url(#g)" stroke="#fff" stroke-width="1.5"/>
<text x="70" y="88" text-anchor="middle" font-family="Russo One,Impact,sans-serif" font-size="32" fill="#19e3ff" style="filter:drop-shadow(0 0 6px #19e3ff)">&lt;/&gt;</text>
<path d="M70 100 74 108 83 109 76 115 78 124 70 119 62 124 64 115 57 109 66 108Z" fill="url(#g)"/></svg>`;

/* ---------- shell ---------- */
function buildShell(){
 const c=$('#content');if(!c)return;
 const page=document.body.dataset.page;role=ME.role;
 const nav=NAV[role].map(([p,i,l])=>`<a class="${p===page?'active':''}" href="${p}.html"><span class="ico">${i}</span>${l}</a>`).join('');
 const hud=(role==='teacher'&&ME.alerts>0?`<a class="chip alert-chip" href="teacher.html" title="Integrity alerts">🔔 <b>${ME.alerts}</b></a>`:'')+(role==='student'?`<div class="chip fire">🔥 <b class="hud-streak">${ME.streak}</b></div><div class="chip xp">⚡ <b class="hud-xp">${ME.xp.toLocaleString()}</b></div>`:'')+`<button class="icon-btn mute-btn" onclick="toggleMute()">${muted?'🔇':'🔊'}</button>`;
 document.body.innerHTML=`<div class="shell"><aside class="sidebar"><a class="brand" href="${HOME[role]}.html">CODE<span>QUEST</span><small>LEVEL UP YOUR CODING</small></a><div class="nav"><div class="nav-label">MENU</div>${nav}</div><div class="side-bottom"><strong>⚔ QUEST TIP</strong>Small steps. Big skills. Clear missions, level up daily.</div></aside><main class="main"><header class="topbar"><button class="player" onclick="openProfile()"><div class="av-sm lvlring"><div class="avface" data-av></div>${role==='student'?`<i class="lvl-badge">${ME.level}</i>`:''}</div><div><div class="pname">${esc(ME.name)}</div><div class="muted small">${role==='student'?esc(ME.title):role==='teacher'?'Quest Master':'Guild Leader'}</div></div></button><div class="hud">${hud}</div></header><h1 class="page-title" style="margin-bottom:18px">${esc(document.body.dataset.title)}</h1></main></div>`;
 $('.main').appendChild(c);refreshAv();
}

/* ---------- login page ---------- */
function pickRole(r,b){$('#role').value=r;document.querySelectorAll('.role-chips button').forEach(x=>x.classList.remove('sel'));b.classList.add('sel');sfx.select()}
async function doLogin(e){
 e&&e.preventDefault();
 const u=$('#username').value.trim(),p=$('#password').value,btn=$('#login-btn'),err=$('#login-err');
 err.textContent='';if(!u||!p){err.textContent='Enter your username and password';sfx.error();return}
 btn.disabled=true;btn.textContent='Checking...';
 try{const j=await API.post('auth/login',{username:u,password:p,role:$('#role').value});sfx.win();document.body.classList.add('warp');setTimeout(()=>location.href=HOME[j.user.role]+'.html',500)}
 catch(x){err.textContent=x.message;sfx.error();btn.disabled=false;btn.textContent='Enter CodeQuest'}
}
function initLogin(){
 API.call('auth/me').then(r=>{window.ALREADY=r.user}).catch(()=>{});
 const f=$('#login-form');f&&f.addEventListener('submit',doLogin);
}
function initSplash(){
 const s=$('#splash');if(!s)return;
 s.insertAdjacentHTML('afterbegin','<div class="rays"></div><div class="particles">'+Array.from({length:30},()=>`<i style="left:${Math.random()*100}%;animation-duration:${4+Math.random()*6}s;animation-delay:-${Math.random()*8}s"></i>`).join('')+'</div>');
 $('#logo-slot').innerHTML=LOGO;
 const bar=$('#bar'),tips=['Loading missions...','Sharpening swords...','Charging XP...','Summoning rivals...'];let p=0;
 const t=setInterval(()=>{p+=Math.random()*8+3;if(p>=100){p=100;clearInterval(t);$('#press').style.display='inline-block';$('#tip').textContent='READY';sfx.ready()}else $('#tip').textContent=tips[Math.floor(p/26)];bar.style.width=p+'%';if(p<100&&Math.random()<.5)tone(300+p*5,0,.04,'square',.015)},180);
 /* logo sound: browsers block audio until the first touch/click/key, so play at once if allowed, else on the very first gesture */
 let introDone=0;const intro=()=>{if(introDone||p>=100)return;introDone=1;sfx.logo();const h=$('#sndhint');h&&h.remove()};
 const a0=ctx();
 if(a0&&a0.state==='running'&&!muted)intro();
 else{$('#tip').insertAdjacentHTML('afterend','<div class="sndhint" id="sndhint">🔊 Tap anywhere for sound</div>');['pointerdown','keydown','touchstart','click'].forEach(ev=>addEventListener(ev,()=>{ctx();setTimeout(intro,30)},{once:true,passive:true}))}
 let done=0;const go=()=>{if(p<100||done)return;done=1;sfx.start();flash();s.classList.add('out');startBgm();if(window.ALREADY)setTimeout(()=>location.href=HOME[ALREADY.role]+'.html',900)};
 s.addEventListener('click',go);document.addEventListener('keydown',go);
}
/* ---- confetti shower ---- */
function confetti(n=120,ms=3800){
 if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;
 let cv=document.getElementById('confetti');if(cv)cv.remove();
 cv=document.createElement('canvas');cv.id='confetti';cv.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:250';document.body.appendChild(cv);
 const x=cv.getContext('2d');cv.width=innerWidth;cv.height=innerHeight;
 const cols=['#ff7a1a','#19e3ff','#ff2e88','#2dff9a','#ffc83d','#ffffff'];
 const ps=Array.from({length:n},()=>({x:Math.random()*cv.width,y:-20-Math.random()*cv.height*.6,w:6+Math.random()*7,h:10+Math.random()*10,vy:2+Math.random()*3.5,vx:-1+Math.random()*2,r:Math.random()*6,vr:-.2+Math.random()*.4,c:cols[Math.random()*cols.length|0],s:Math.random()*6.28}));
 const t0=performance.now();
 (function f(t){const e=t-t0;x.clearRect(0,0,cv.width,cv.height);let alive=0;
  ps.forEach(p=>{p.y+=p.vy;p.s+=.05;p.x+=p.vx+Math.sin(p.s)*.8;p.r+=p.vr;if(p.y<cv.height+30){alive++;x.save();x.translate(p.x,p.y);x.rotate(p.r);x.globalAlpha=e>ms-800?Math.max(0,(ms-e)/800):1;x.fillStyle=p.c;x.fillRect(-p.w/2,-p.h/2,p.w,p.h);x.restore()}});
  if(alive&&e<ms)requestAnimationFrame(f);else cv.remove()})(t0);
}
/* ---- entrance animation + count-up ---- */
function stagger(){
 let i=0;document.querySelectorAll('.main .card,.main .task,.main .tile,.main .hero,.main .stage,.main .section-head').forEach(e=>{
  if(e.closest('.modal')||e.closest('.rank-list')||e.classList.contains('rise'))return;e.classList.add('rise');e.style.setProperty('--i',Math.min(i++,14))});
 document.querySelectorAll('.chart-bars .bar').forEach((b,k)=>b.style.setProperty('--i',k));
}
function countUp(el){
 const m=el.textContent.trim().match(/^([\d,]+)(%?)$/);if(!m)return;
 const to=+m[1].replace(/,/g,''),suf=m[2],t0=performance.now();
 (function f(t){const k=Math.min(1,(t-t0)/1100),e=1-Math.pow(1-k,3);el.textContent=Math.round(to*e).toLocaleString()+suf;if(k<1)requestAnimationFrame(f)})(t0);
}

/* ---------- boot ---------- */
document.addEventListener('click',e=>{if(e.target.closest('a,button,.btn')&&!e.target.closest('.mute-btn'))sfx.click();startBgm()});
document.addEventListener('DOMContentLoaded',async()=>{
 const page=document.body.dataset.page;
 if(page==='login'){initSplash();initLogin();return}
 try{ME=(await API.me()).user}catch(e){location.href='index.html';return}
 const allowed=(document.body.dataset.roles||'').split(',');
 if(!allowed.includes(ME.role)){location.href=HOME[ME.role]+'.html';return}
 buildShell();
 if(ME.must_change_password)changePassword(true);
 if(ME.role==='teacher'&&ME.alerts>0)setTimeout(()=>toast('⚠ '+ME.alerts+' new integrity alert'+(ME.alerts>1?'s':'')+' — open the Teacher dashboard',true),900);
 try{if(PAGES[page])await PAGES[page]()}catch(e){fail(e);$('#content').insertAdjacentHTML('beforeend',`<div class="card"><p>⚠ ${esc(e.message)}</p></div>`)}
 paintXp();refreshAv();stagger();document.querySelectorAll('.main .stat-value').forEach(countUp);
 if(typeof PAGES_AFTER==='function')PAGES_AFTER();
});
