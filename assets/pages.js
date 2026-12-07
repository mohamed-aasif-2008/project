/* CodeQuest page renderers (each PAGES.x fills #content using data from the PHP API) */
const R=s=>$('#content').innerHTML=s;
const levelPill=l=>`<span class="pill ${{EASY:'green',MEDIUM:'yellow',HARD:'red'}[l]||''}">${l}</span>`;
const dueText=d=>d?fmtDate(d):'No deadline';
const isLate=d=>d&&new Date(d+'T23:59:59')<new Date();

/* ============================================================ STUDENT ============================================================ */
let chestUntil=0;
function paintChest(claimed){
  const c=$('#chest');if(!c)return;
  c.classList.toggle('claimed',claimed);
  c.querySelector('b').textContent=claimed?'📭':'🎁';
  c.querySelector('strong').textContent=claimed?'CHEST OPENED':'DAILY CHEST';
  c.querySelector('p').innerHTML=claimed?'<span class="cd" id="cd"></span><br><span class="small">Next chest after midnight</span>':'Tap to claim +50 XP';
  c.dataset.claimed=claimed?1:0;tickChest();
}
function tickChest(){
  const e=$('#cd');if(!e)return;
  const s=Math.max(0,Math.floor((chestUntil-Date.now())/1000)),p=v=>String(v).padStart(2,'0');
  e.textContent=p(Math.floor(s/3600))+':'+p(Math.floor(s%3600/60))+':'+p(s%60);
  if(s===0){const c=$('#chest');if(c)paintChest(false)}
}
setInterval(tickChest,1000);
async function claimChest(){
  const c=$('#chest');if(!c)return;
  if(c.dataset.claimed==='1'){sfx.error();toast('Already opened today. Come back tomorrow!',true);return}
  try{const r=await API.post('student/chest');setUser(r.user);chestUntil=new Date().setHours(24,0,0,0);paintChest(true);xpPop(r.xp_awarded)}
  catch(e){fail(e);if(/already/i.test(e.message)){chestUntil=new Date().setHours(24,0,0,0);paintChest(true)}}
}

PAGES.student=async()=>{
  const d=await API.get('student/lobby');setUser(d.user);
  chestUntil=Date.now()+d.chest.seconds_left*1000;
  const first=d.missions.find(m=>m.type==='programming');
  R(`<div class="lobby"><section><div class="card"><div class="eyebrow">DAILY MISSIONS</div>
   ${d.daily.map(m=>`<div class="mission"><div class="row"><span>${esc(m.title)}</span><b style="color:var(--gold)">${esc(m.reward)}</b></div><div class="progress" style="margin:6px 0"><span style="width:${m.done/m.goal*100}%"></span></div><div class="muted small">${m.done>=m.goal?'Complete ✔':m.done+' / '+m.goal}</div></div>`).join('')}</div>
   <div class="card chest" id="chest" role="button" tabindex="0"><b>🎁</b><strong>DAILY CHEST</strong><p class="muted small">Tap to claim +${d.chest.xp} XP</p></div></section>
   <section class="stage"><div class="hero-av"><div class="lvlring" style="width:100%;height:100%;padding:8px"><div class="avface" data-av></div></div></div><div class="nameplate">${esc(ME.name)}</div>
    <div><span class="rankbadge">◆ ${esc(ME.rank)}</span> <span class="pill yellow">LV ${ME.level} · ${esc(ME.title)}</span></div>
    <div style="max-width:300px;margin:12px auto 0"><div class="progress"><span class="xp-bar" style="width:${ME.pct}%"></span></div><div class="muted small xp-text"></div></div></section>
   <section><a class="battle-btn" href="${first?'coding.html?id='+first.id:'assignments.html'}" style="text-align:center">⚔ START BATTLE</a>
    <div class="menu-tiles"><a class="tile" href="assignments.html"><b>📜</b>MISSIONS</a><a class="tile" href="interview.html"><b>💼</b>INTERVIEW</a><a class="tile" href="leaderboard.html"><b>🏆</b>RANK</a><a class="tile" href="profile.html"><b>🎁</b>REWARDS</a></div>
    <div class="card" style="margin-top:12px">${d.missions.length?d.missions.map(m=>`<div class="task"><div><strong>${esc(m.title)}</strong><p>${m.type==='file'?'File mission':'Boss'} · ${m.due_date?'due '+fmtDate(m.due_date):'no deadline'}</p></div><div style="display:flex;gap:8px;align-items:center"><span class="pill yellow">+${m.xp} XP</span><a class="btn" href="${m.type==='file'?'assignments.html':'coding.html?id='+m.id}">${m.type==='file'?'Open':'Play'}</a></div></div>`).join(''):'<p class="muted" style="padding:10px">🎉 No pending missions. Try the Interview section!</p>'}</div></section></div>`);
  const c=$('#chest');c.onclick=claimChest;c.onkeydown=e=>{if(e.key==='Enter')claimChest()};
  paintChest(d.chest.claimed);
};

PAGES.assignments=()=>ME.role==='student'?studentMissions():teacherMissions();

async function studentMissions(){
  const d=await API.get('student/assignments');const s=d.stats;
  R(`<div class="hero"><div class="eyebrow">ACTIVE QUESTS</div><h2>Ready for your next challenge?</h2><p>Solve coding problems or upload project files before the deadline.</p></div>
   <div class="grid stats"><div class="card"><div class="stat-label">PROGRAMMING</div><div class="stat-value">${s.programming}</div><div class="muted small">Solve in Arena</div></div><div class="card"><div class="stat-label">FILE TASKS</div><div class="stat-value">${s.file}</div><div class="muted small">Upload work</div></div><div class="card"><div class="stat-label">COMPLETED</div><div class="stat-value">${s.completed}</div><div class="muted small">Great progress!</div></div><div class="card"><div class="stat-label">PENDING REVIEW</div><div class="stat-value">${s.pending}</div><div class="muted small">Waiting for teacher</div></div></div>
   <div class="card">${d.assignments.length?d.assignments.map(a=>{
     const late=!a.solved&&isLate(a.due_date);
     let act='';
     if(a.type==='programming')act=`<a class="btn ${a.solved?'done':''}" href="coding.html?id=${a.id}">${a.solved?'✔ Solved · Practise':'Enter Arena'}</a>`;
     else if(a.solved)act=`<button class="btn ghost" data-fb="${a.id}">View feedback</button>`;
     else if(a.state==='pending')act=`<span class="pill yellow">Waiting for review</span>`;
     else act=`<label class="btn secondary" style="cursor:pointer">${a.state==='evaluated'?'Upload again':'Upload file'}<input type="file" hidden data-up="${a.id}"></label>${a.state==='evaluated'?`<button class="btn ghost" data-fb="${a.id}">Feedback</button>`:''}`;
     return `<div class="task"><div><strong><span class="pill ${a.solved?'green':a.type==='file'?'yellow':''}">${a.solved?'COMPLETED':a.type==='file'?'FILE SUBMISSION':'PROGRAMMING · '+a.level}</span>${late?' <span class="pill red">OVERDUE</span>':''}<br>${esc(a.title)}</strong><p>${esc((a.description||'').slice(0,90))} · Due ${dueText(a.due_date)} · ${a.solved&&a.type==='file'?` · <b style="color:var(--gold)">+${a.xp_earned} XP earned</b>`:' · +'+a.xp+' XP'}${a.marks!=null?' · '+a.marks+'/'+a.max_marks+' marks':''}</p></div><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${act}</div></div>`}).join(''):'<p class="muted" style="padding:14px">No missions yet. Your teacher will publish them here.</p>'}</div>`);
  document.querySelectorAll('[data-up]').forEach(i=>i.onchange=async()=>{
    const f=i.files[0];if(!f)return;const fd=new FormData();fd.append('assignment_id',i.dataset.up);fd.append('file',f);
    try{await API.upload('student/upload',fd);toast('📎 '+f.name+' uploaded');sfx.win();await studentMissions();stagger()}catch(e){fail(e)}});
  document.querySelectorAll('[data-fb]').forEach(b=>b.onclick=()=>{
    const a=d.assignments.find(x=>x.id==b.dataset.fb);
    openModal(`<h2>${esc(a.title)}</h2><div class="muted small">Teacher feedback</div><div class="stat-value" style="margin:12px 0">${a.marks??'–'} / ${a.max_marks}</div><p>${esc(a.feedback||'No written feedback yet.')}</p><button class="btn" style="margin-top:14px;width:100%" onclick="closeModal()">Got it</button>`);sfx.select()});
}

PAGES.coding=async()=>{
  const id=+new URLSearchParams(location.search).get('id');
  if(!id){location.href='assignments.html';return}
  const d=await API.get('student/assignment',{id});
  if(d.type==='file'){location.href='assignments.html';return}
  const langs=d.language==='any'?['py','java','c','cpp']:[d.language];
  await Arena.open($('#content'),{context:'assignment',id:d.id,title:d.title,level:d.level,tag:'BOSS QUEST · '+d.level,xp:d.xp,description:d.description,input_format:d.input_format,
    samples:d.samples,languages:langs,lang:langs.includes(d.last_language)?d.last_language:langs[0],solved:d.solved,lastCode:d.last_code,lastLang:d.last_language,starter_code:d.starter_code,
    onBack:()=>location.href='assignments.html',backLabel:'Missions'});
};

/* ---------- leaderboard : podium + pie + confetti ---------- */
PAGES.leaderboard=async()=>{
  let scope=localStorage.cq_scope||'all';if(scope==='class'&&!ME.classroom_id)scope='all';
  const draw=async()=>{
    const d=await API.get('common/leaderboard',{scope});
    const C=['var(--ora)','var(--cy)','var(--mag)','var(--grn)','var(--gold)'],medal=['🥇','🥈','🥉'];
    const pl=d.top.map(p=>({...p}));if(!pl.length){R('<div class="card"><p class="muted">No players yet.</p></div>');return}
    const pie=pl.slice(0,5),tot=pie.reduce((s,p)=>s+p.xp,0)||1,R0=70,L=2*Math.PI*R0;let off=0;
    const lens=pie.map(p=>p.xp/tot*L);
    const arcs=pie.map((p,i)=>{const s=`<circle data-i="${i}" cx="100" cy="100" r="${R0}" stroke="${C[i]}" stroke-dasharray="0 ${L}" stroke-dashoffset="${-off}"/>`;off+=lens[i];return s}).join('');
    const hts=[170,125,95],dly=[.9,.5,.2];
    const podium=[1,0,2].filter(k=>pl[k]).map(k=>`<div class="pod ${pl[k].is_me?'me':''}"><div class="pod-av">${medal[k]}</div><div class="pod-name">${esc(pl[k].name)}${pl[k].is_me?' (You)':''}</div><div class="pod-xp">${pl[k].xp.toLocaleString()} XP</div><div class="pod-bar pb${k+1}" style="--h:${hts[k]}px;animation-delay:${dly[k]}s"><b>${k+1}</b></div></div>`).join('');
    const tabs=ME.classroom_id?`<div class="tabs" style="margin-bottom:12px"><button class="${scope==='class'?'sel':''}" data-scope="class">My class</button><button class="${scope==='all'?'sel':''}" data-scope="all">Everyone</button></div>`:'';
    const goal=d.my_rank?(d.my_rank<=3?'<div class="muted">You are in the top 3! 🏆</div>':`<div class="muted">${d.xp_to_top3.toLocaleString()} XP to go</div>`):'';
    R(`${tabs}<div class="podium">${podium}</div><div class="rank-wrap" id="rank-root"><div><div class="card"><div class="eyebrow" style="margin-bottom:10px">XP SHARE · TOP ${pie.length}</div><div class="donut-box"><svg class="donut" viewBox="0 0 200 200">${arcs}</svg><div class="donut-c"><b id="dc-b">${tot.toLocaleString()}</b><span id="dc-s">Total XP</span></div></div>
     <div class="legend">${pie.map((p,i)=>`<button data-i="${i}"><i style="background:${C[i]}"></i>${esc(p.name)}${p.is_me?' (You)':''}<em>${Math.round(p.xp/tot*100)}%</em></button>`).join('')}</div></div></div>
     <div class="card rank-list">${pl.map((p,i)=>`<div class="task ${p.is_me?'me':''}" style="--i:${i}"><div class="person"><div class="mini-avatar">${i<3?medal[i]:esc(p.name[0])}</div><div><strong>${i+1} · ${esc(p.name)}${p.is_me?' (You)':''}</strong><p>Level ${p.level} · ${p.xp.toLocaleString()} XP</p></div></div>${p.is_me?'<span class="pill">Your rank</span>':i===0?'<span class="pill green">Top coder</span>':''}</div>`).join('')}
      ${d.me?`<div class="task me"><div class="person"><div class="mini-avatar">${esc(d.me.name[0])}</div><div><strong>${d.my_rank} · ${esc(d.me.name)} (You)</strong><p>Level ${d.me.level} · ${d.me.xp.toLocaleString()} XP</p></div></div><span class="pill">Your rank</span></div>`:''}</div></div>
     ${d.my_rank?`<div class="section-head"><h2>Next milestone</h2></div><div class="card"><div style="display:flex;justify-content:space-between"><strong>Reach the top 3</strong>${goal}</div><div class="progress"><span style="width:${Math.min(100,Math.round(d.my_xp/((d.top[2]?.xp||d.my_xp)+1)*100))}%"></span></div><div class="muted small">Your rank: #${d.my_rank} of ${d.total}</div></div>`:''}`);
    document.querySelectorAll('[data-scope]').forEach(b=>b.onclick=()=>{scope=b.dataset.scope;localStorage.cq_scope=scope;sfx.select();draw()});
    setTimeout(()=>document.querySelectorAll('.donut circle').forEach((c,i)=>setTimeout(()=>c.setAttribute('stroke-dasharray',`${lens[i]} ${L-lens[i]}`),i*280)),500);
    setTimeout(()=>{confetti(150,4200);sfx.cheer()},900);
    const box=$('#rank-root'),hl=i=>{box.querySelectorAll('.donut circle').forEach((c,k)=>{c.classList.toggle('on',k===i);c.classList.toggle('dim',i!==null&&k!==i)});
      box.querySelectorAll('.legend button').forEach((c,k)=>c.classList.toggle('on',k===i));
      $('#dc-b').textContent=i===null?tot.toLocaleString():Math.round(pie[i].xp/tot*100)+'%';$('#dc-s').textContent=i===null?'Total XP':pie[i].name+' · '+pie[i].xp.toLocaleString()+' XP'};
    let pin=null;box.querySelectorAll('[data-i]').forEach(e=>{const i=+e.dataset.i;e.onmouseenter=()=>hl(i);e.onmouseleave=()=>hl(pin);e.onclick=()=>{pin=pin===i?null:i;hl(pin);sfx.select()}});
  };
  await draw();
};

PAGES.profile=async()=>{
  const d=await API.get('student/profile');setUser(d.user);
  R(`<div class="hero"><div class="eyebrow">YOUR CODING IDENTITY</div><h2>Progress looks good on you, ${esc(ME.name.split(' ')[0])}.</h2><p>Every challenge and milestone, recorded.</p></div>
   <div class="grid stats"><div class="card"><div class="stat-label">TOTAL XP</div><div class="stat-value xp-total">${ME.xp.toLocaleString()}</div><div class="muted small">Level ${ME.level} · ${esc(ME.rank)}</div></div><div class="card"><div class="stat-label">BADGES</div><div class="stat-value">${d.unlocked}</div><div class="muted small">of ${d.total_badges}</div></div><div class="card"><div class="stat-label">BEST STREAK</div><div class="stat-value">${d.best_streak}</div><div class="muted small">days</div></div><div class="card"><div class="stat-label">SOLVED</div><div class="stat-value">${d.solved}</div><div class="muted small">missions + interview</div></div></div>
   <div class="section-head"><h2>Badge collection</h2><span class="muted small">${d.unlocked} of ${d.total_badges} unlocked</span></div>
   <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr))">${d.badges.map(b=>`<div class="card badge-card ${b.unlocked?'':'locked'}"><div class="badge-icon">${b.icon}</div><strong>${esc(b.name)}</strong><p class="muted small">${esc(b.desc)}</p><span class="pill ${b.unlocked?'green':'yellow'}">${b.unlocked?'Unlocked':'Locked'}</span></div>`).join('')}</div>`);
};

/* ============================================================ TEACHER ============================================================ */
async function teacherMissions(){
  const d=await API.get('teacher/assignments');
  R(`<div class="section-head"><h2>Missions you created</h2><button class="btn" id="new-a">＋ Create mission</button></div>
   <div class="card"><div class="table-wrap"><table class="table"><thead><tr><th>MISSION</th><th>SQUAD</th><th>TYPE</th><th>DUE</th><th>SOLVED</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>
   ${d.assignments.map(a=>`<tr><td>${esc(a.title)}</td><td>${esc(a.classroom)}</td><td>${a.type==='file'?'File':'Code · '+a.level+' · '+(a.language==='any'?'any':a.language.toUpperCase())}</td><td>${dueText(a.due_date)}</td><td>${a.solved}/${a.students}</td><td><span class="pill ${a.status==='published'?'green':'yellow'}">${a.status}</span></td><td><button class="btn secondary" data-e="${a.id}">Edit</button> <button class="btn ghost" data-d="${a.id}">Delete</button></td></tr>`).join('')||'<tr><td colspan="7" class="muted">No missions yet. Create the first one!</td></tr>'}
   </tbody></table></div></div>`);
  $('#new-a').onclick=()=>assignmentForm();
  document.querySelectorAll('[data-e]').forEach(b=>b.onclick=()=>assignmentForm(+b.dataset.e));
  document.querySelectorAll('[data-d]').forEach(b=>b.onclick=async()=>{if(!await confirmBox('Delete this mission and all its submissions?'))return;try{await API.post('teacher/assignment_delete',{id:+b.dataset.d});toast('Deleted');await teacherMissions();stagger()}catch(e){fail(e)}});
}

async function assignmentForm(id){
  const cl=(await API.get('common/classrooms')).classrooms.filter(c=>c.status==='active');
  if(!cl.length){toast('You have no classroom yet. Ask the admin to assign one.',true);return}
  const a=id?await API.get('teacher/assignment_get',{id}):{title:'',description:'',type:'programming',level:'EASY',language:'any',xp:100,max_marks:100,due_date:'',input_format:'',status:'published',classroom_id:cl[0].id,tests:[{stdin:'',expected:'',is_sample:1}]};
  const sel=(n,opts,v)=>`<select name="${n}">${opts.map(o=>`<option value="${o[0]}" ${String(o[0])===String(v)?'selected':''}>${o[1]}</option>`).join('')}</select>`;
  const m=openModal(`<h2>${id?'Edit':'Create'} mission</h2><form id="af" novalidate>
   <div class="field"><label>Title *</label><input name="title" value="${esc(a.title)}"></div>
   <div class="grid2"><div class="field"><label>Squad *</label>${sel('classroom_id',cl.map(c=>[c.id,esc(c.name)]),a.classroom_id)}</div>
    <div class="field"><label>Type</label>${sel('type',[['programming','Programming (auto-judged)'],['file','File upload (teacher reviews)']],a.type)}</div></div>
   <div class="grid2"><div class="field"><label>Level</label>${sel('level',['EASY','MEDIUM','HARD'].map(x=>[x,x]),a.level)}</div>
    <div class="field" id="lang-f"><label>Language</label>${sel('language',[['any','Student chooses'],['py','Python only'],['java','Java only'],['c','C only'],['cpp','C++ only']],a.language)}</div></div>
   <div class="grid2"><div class="field"><label>XP reward</label><input name="xp" type="number" min="0" value="${a.xp}"></div><div class="field"><label>Due date</label><input name="due_date" type="date" value="${esc(a.due_date||'')}"></div></div>
   <div class="field" id="marks-f"><label>Max marks</label><input name="max_marks" type="number" min="1" value="${a.max_marks}"></div>
   <div class="field"><label>Description</label><textarea name="description" rows="3">${esc(a.description)}</textarea></div>
   <div class="field" id="fmt-f"><label>Input format (shown to students)</label><input name="input_format" value="${esc(a.input_format||'')}" placeholder="Line 1: N · Line 2: N integers"></div>
   <div id="tests-f"><div class="eyebrow" style="margin:6px 0">TEST CASES <span class="muted small">(sample = shown to students, others stay hidden)</span></div><div id="tests"></div><button type="button" class="btn secondary" id="add-t">＋ Add test</button></div>
   <div class="field"><label>Status</label>${sel('status',[['published','Published'],['draft','Draft (hidden)']],a.status)}</div>
   <div class="err" id="af-err"></div><button class="btn" style="width:100%;margin-top:10px">${id?'Save changes':'Publish mission'}</button></form>`,{wide:true});
  const f=m.querySelector('#af');
  const addT=t=>{const d=document.createElement('div');d.className='trow';d.innerHTML=`<textarea rows="2" placeholder="Input (stdin)" class="t-in">${esc(t.stdin)}</textarea><textarea rows="2" placeholder="Expected output" class="t-out">${esc(t.expected)}</textarea><label class="small"><input type="checkbox" class="t-s" ${t.is_sample?'checked':''}> sample</label><button type="button" class="btn ghost t-x">✕</button>`;d.querySelector('.t-x').onclick=()=>d.remove();m.querySelector('#tests').appendChild(d)};
  (a.tests&&a.tests.length?a.tests:[{stdin:'',expected:'',is_sample:1}]).forEach(addT);
  m.querySelector('#add-t').onclick=()=>addT({stdin:'',expected:'',is_sample:0});
  const sync=()=>{const file=f.type.value==='file';['#tests-f','#lang-f','#fmt-f'].forEach(s=>m.querySelector(s).style.display=file?'none':'');m.querySelector('#marks-f').style.display=file?'':'none'};
  f.type.onchange=sync;sync();
  f.onsubmit=async e=>{e.preventDefault();const g=n=>f.elements[n].value;
    if(!g('title').trim()){m.querySelector('#af-err').textContent='Title is required';return}
    const tests=[...m.querySelectorAll('.trow')].map(r=>({stdin:r.querySelector('.t-in').value,expected:r.querySelector('.t-out').value,is_sample:r.querySelector('.t-s').checked?1:0}));
    try{await API.post('teacher/assignment_save',{id:id||0,title:g('title'),classroom_id:+g('classroom_id'),type:g('type'),level:g('level'),language:g('language'),xp:+g('xp'),max_marks:+g('max_marks'),due_date:g('due_date'),description:g('description'),input_format:g('input_format'),status:g('status'),tests});
      closeModal(true);toast('Mission saved ✔');sfx.win();if(document.body.dataset.page==='assignments'){await teacherMissions();stagger()}}
    catch(x){m.querySelector('#af-err').textContent=x.message;sfx.error()}};
}

PAGES.teacher=async()=>{
  const d=await API.get('teacher/dashboard');
  const al=d.alerts||[],unseen=al.filter(a=>!+a.seen).length;
  R(`${al.length?`<div class="card alert-card"><div class="section-head" style="margin:0 0 8px"><h2>⚠ Integrity alerts ${unseen?`<span class="pill red">${unseen} new</span>`:''}</h2>${unseen?'<button class="btn secondary" id="al-all">Mark all seen</button>':''}</div>${al.map(a=>`<div class="task ${+a.seen?'':'unseen'}"><div><strong>${esc(a.title)}</strong><p>${esc(a.detail)} · ${fmtDate(a.created_at)}</p></div>${+a.seen?'':`<button class="btn ghost" data-seen="${a.id}">Seen</button>`}</div>`).join('')}</div>`:''}<div class="hero"><div class="eyebrow">YOUR SQUADS · ${new Date().getFullYear()}</div><h2>Train the next generation of developers.</h2><p>Publish quests, review submissions and watch every student level up.</p><a class="btn" href="assignments.html">＋ Create Assignment</a></div>
   <div class="grid stats"><div class="card"><div class="stat-label">CLASSROOMS</div><div class="stat-value">${d.classrooms}</div><div class="muted small">Assigned to you</div></div><div class="card"><div class="stat-label">STUDENTS</div><div class="stat-value">${d.students}</div><div class="muted small"></div></div><div class="card"><div class="stat-label">ACTIVE TASKS</div><div class="stat-value">${d.active_tasks}</div><div class="muted small"></div></div><div class="card"><div class="stat-label">TO REVIEW</div><div class="stat-value">${d.to_review}</div><div class="muted small">Needs attention</div></div></div>
   <div class="grid content-grid"><section><div class="section-head"><h2>Your classrooms</h2><a class="muted small" href="classrooms.html">View all →</a></div><div class="card">${d.class_list.map(c=>`<div class="task"><div><strong>${esc(c.name)}</strong><p>${c.students} students · ${c.tasks} missions</p></div><span class="pill green">${c.completion}% done</span></div>`).join('')||'<p class="muted" style="padding:10px">No classroom assigned yet.</p>'}</div>
   <div class="section-head"><h2>Latest submissions</h2></div><div class="card">${d.latest.map(s=>`<div class="task"><div><strong>${esc(s.title)}</strong><p>${esc(s.student)} · ${esc(s.classroom)} · ${fmtDate(s.created_at)}</p></div><a class="btn secondary" href="submissions.html">Review</a></div>`).join('')||'<p class="muted" style="padding:10px">No submissions yet.</p>'}</div></section>
   <aside><div class="section-head"><h2>Squad performance</h2></div><div class="card">${d.class_list.map(c=>`<div style="display:flex;justify-content:space-between;margin-top:14px"><strong>${esc(c.name)}</strong><b>${c.completion}%</b></div><div class="progress"><span style="width:${c.completion}%"></span></div>`).join('')||'<p class="muted">–</p>'}</div></aside></div>`);
  const seen=async id=>{try{await API.post('teacher/alert_seen',{id});ME.alerts=id?Math.max(0,ME.alerts-1):0;await PAGES.teacher();document.querySelector('.alert-chip')?.remove();stagger()}catch(e){fail(e)}};
  document.querySelectorAll('[data-seen]').forEach(b=>b.onclick=()=>seen(+b.dataset.seen));
  const all=$('#al-all');if(all)all.onclick=()=>seen(0);
};

PAGES.submissions=async()=>{
  let st='';
  const draw=async()=>{
    const d=await API.get('teacher/submissions',{status:st});const s=d.stats;
    R(`<div class="grid stats"><div class="card"><div class="stat-label">TOTAL</div><div class="stat-value">${s.total}</div></div><div class="card"><div class="stat-label">NEEDS REVIEW</div><div class="stat-value">${s.pending}</div></div><div class="card"><div class="stat-label">EVALUATED / PASSED</div><div class="stat-value">${s.done}</div></div><div class="card"><div class="stat-label">AVG MARKS</div><div class="stat-value">${s.avg}%</div></div></div>
     <div class="card"><div class="section-head"><div class="tabs"><button class="${st===''?'sel':''}" data-f="">All</button><button class="${st==='pending'?'sel':''}" data-f="pending">Needs review</button><button class="${st==='done'?'sel':''}" data-f="done">Done</button></div><input id="search" oninput="filterRows()" placeholder="Search..." style="max-width:220px;background:#07041a;border:2px solid var(--line);padding:10px;color:#fff"></div>
     <div class="table-wrap"><table class="table"><thead><tr><th>STUDENT</th><th>MISSION</th><th>TYPE</th><th>SUBMITTED</th><th>RESULT</th><th>ACTION</th></tr></thead><tbody>
     ${d.submissions.map(x=>`<tr data-search><td>${esc(x.student)}<br><span class="muted small">${esc(x.classroom)}</span></td><td>${esc(x.title)}</td><td>${x.type==='file'?'File upload':'Programming'}</td><td>${fmtDate(x.created_at)}</td>
      <td>${x.status==='pending'?'<span class="pill yellow">Pending</span>':x.type==='programming'?`<span class="pill ${x.status==='accepted'?'green':'red'}">${x.passed}/${x.total} tests</span>`:`<span class="pill green">${x.marks}/${x.max_marks}</span>`}${x.type==='programming'&&x.marks!=null?` <span class="pill">${x.marks}/${x.max_marks}</span>`:''}</td>
      <td><button class="btn ${x.status==='pending'?'':'secondary'}" data-ev="${x.id}">${x.status==='pending'?'Evaluate':'View'}</button></td></tr>`).join('')||'<tr><td colspan="6" class="muted">Nothing here.</td></tr>'}</tbody></table></div></div>`);
    document.querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>{st=b.dataset.f;sfx.click();draw()});
    document.querySelectorAll('[data-ev]').forEach(b=>b.onclick=()=>evalModal(+b.dataset.ev,draw));
  };
  await draw();
};
async function evalModal(id,after){
  const s=await API.get('teacher/submission_get',{id}).catch(e=>{fail(e);return null});if(!s)return;
  const body=s.type==='file'?`<p>📎 <a href="api/index.php?r=common/download&id=${s.id}" style="color:var(--cy)">${esc(s.file_name||'Download file')}</a></p>`:`<div class="muted small">${LANG_N(s.language)} · ${s.passed}/${s.total} tests passed</div><pre class="codeblock">${esc(s.code||'')}</pre>`;
  const m=openModal(`<h2>${esc(s.title)}</h2><div class="muted small">${esc(s.student)} · ${fmtDate(s.created_at)}</div>${s.flags>0?`<div class="status-banner" style="border-color:var(--mag);color:var(--mag);background:#ff2e8814;margin-top:10px">⚠ Integrity warnings on this mission: <b>${s.flags}</b> (cut/copy/paste or tab switching)</div>`:''}${body}
   <form id="ef" novalidate><div class="field"><label>Marks (0 – ${s.max_marks})</label><input name="marks" type="number" min="0" max="${s.max_marks}" value="${s.marks??''}"></div><div class="field"><label>Feedback</label><textarea name="feedback" rows="3">${esc(s.feedback||'')}</textarea></div><div class="err" id="ef-err"></div><button class="btn" style="width:100%">Save evaluation</button></form>`,{wide:true});
  m.querySelector('#ef').onsubmit=async e=>{e.preventDefault();const f=e.target;
    try{const r=await API.post('teacher/evaluate',{id:s.id,marks:f.marks.value===''?-1:+f.marks.value,feedback:f.feedback.value});closeModal(true);toast('Saved'+(r.xp_awarded?' · student got +'+r.xp_awarded+' XP':''));sfx.win();after&&after()}
    catch(x){m.querySelector('#ef-err').textContent=x.message;sfx.error()}};
}
const LANG_N=l=>({c:'C',cpp:'C++',py:'Python',java:'Java'}[l]||l||'');

/* ============================================================ ADMIN ============================================================ */
function bars(week){return `<div class="chart-bars">${week.map(w=>`<div class="bar" style="height:${Math.max(6,w.pct)}%"></div>`).join('')}</div><div class="readout" id="readout">Tap a bar to see the day's activity.</div><div class="bar-labels">${week.map(w=>`<span>${w.day}</span>`).join('')}</div>`}
function bindBars(week){const bs=document.querySelectorAll('.chart-bars .bar'),r=$('#readout');bs.forEach((b,i)=>{b.tabIndex=0;const show=()=>{bs.forEach(x=>x.classList.remove('sel'));b.classList.add('sel');r.textContent=week[i].day+' · '+week[i].count+' XP events';sfx.click()};b.onclick=show;b.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();show()}}})}

PAGES.admin=async()=>{
  const d=await API.get('admin/stats');
  R(`<div class="hero"><div class="eyebrow">COLLEGE COMMAND BASE</div><h2>One campus. One coding arena.</h2><p>Manage users, organize classrooms and track progress from one workspace.</p><a class="btn" href="classrooms.html">Manage Classrooms</a></div>
   <div class="grid stats"><div class="card"><div class="stat-label">STUDENTS</div><div class="stat-value">${d.students}</div><div class="muted small">Registered learners</div></div><div class="card"><div class="stat-label">TEACHERS</div><div class="stat-value">${d.teachers}</div><div class="muted small">Across departments</div></div><div class="card"><div class="stat-label">CLASSROOMS</div><div class="stat-value">${d.classrooms}</div><div class="muted small">Active sections</div></div><div class="card"><div class="stat-label">COMPLETION</div><div class="stat-value">${d.completion}%</div><div class="muted small">Missions solved</div></div></div>
   <div class="grid content-grid"><section><div class="section-head"><h2>Platform activity</h2><span class="muted small">Last 7 days</span></div><div class="card">${bars(d.week)}</div>
    <div class="section-head"><h2>Live feed</h2></div><div class="card">${d.feed.map(f=>`<div class="task"><div><strong>${esc(f.title)}</strong><p>${esc(f.detail)}</p></div><span class="muted small">${fmtDate(f.created_at)}</span></div>`).join('')||'<p class="muted" style="padding:10px">Nothing yet.</p>'}</div></section>
    <aside><div class="section-head"><h2>Quick actions</h2></div><div class="card" style="display:grid;gap:10px"><a class="btn" href="teachers.html">＋ Create Teacher</a><a class="btn secondary" href="students.html">＋ Add Students</a><a class="btn secondary" href="classrooms.html">＋ Create Classroom</a><a class="btn secondary" href="reports.html">View Reports</a></div>
    <div class="section-head"><h2>Top squads</h2></div><div class="card">${d.top_classes.map((c,i)=>`<div class="task"><div><strong>${['🥇','🥈','🥉'][i]} ${esc(c.name)}</strong><p>${c.students} students</p></div><span class="pill ${i?'':'green'}">${Number(c.avg_xp).toLocaleString()} avg XP</span></div>`).join('')||'<p class="muted" style="padding:10px">–</p>'}</div></aside></div>`);
  bindBars(d.week);
};

PAGES.teachers=async()=>{
  const draw=async()=>{
    const [d,c]=await Promise.all([API.get('admin/teachers'),API.get('common/classrooms')]);
    R(`<div class="section-head"><h2>Create and manage teacher accounts</h2><button class="btn" id="new-t">＋ Create Teacher</button></div>
     <div class="grid stats"><div class="card"><div class="stat-label">TEACHERS</div><div class="stat-value">${d.total}</div></div><div class="card"><div class="stat-label">ACTIVE</div><div class="stat-value">${d.active}</div></div><div class="card"><div class="stat-label">MISSIONS PUBLISHED</div><div class="stat-value">${d.assignments}</div></div><div class="card"><div class="stat-label">PENDING REVIEWS</div><div class="stat-value">${d.pending}</div></div></div>
     <div class="card"><div class="section-head"><h2>All teachers</h2><input id="search" oninput="filterRows()" placeholder="Search..." style="max-width:220px;background:#07041a;border:2px solid var(--line);padding:10px;color:#fff"></div><div class="table-wrap"><table class="table"><thead><tr><th>NAME</th><th>USERNAME</th><th>DEPARTMENT</th><th>CLASSES</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>
     ${d.teachers.map(t=>`<tr data-search><td>${esc(t.name)}<br><span class="muted small">${esc(t.email||'')}</span></td><td>${esc(t.username)}</td><td>${esc(t.department)}</td><td>${t.classes}</td><td><span class="pill ${t.status==='active'?'green':'red'}">${t.status}</span></td>
      <td class="acts"><button class="btn secondary" data-e="${t.id}">Edit</button> <button class="btn ghost" data-r="${t.id}">Reset pw</button> <button class="btn ghost" data-s="${t.id}" data-st="${t.status}">${t.status==='active'?'Disable':'Enable'}</button> <button class="btn ghost" data-x="${t.id}">Delete</button></td></tr>`).join('')||'<tr><td colspan="6" class="muted">No teachers yet.</td></tr>'}</tbody></table></div></div>`);
    const form=t=>formModal({title:t?'Edit teacher':'Create teacher',submit:t?'Save':'Create account',note:t?'':'A temporary password is generated. The teacher must change it at first login.',
      fields:[{name:'name',label:'Full name',req:1,value:t?.name},{name:'username',label:'Username',req:1,value:t?.username,hint:'Used to login'},{name:'email',label:'Email',value:t?.email},{name:'department',label:'Department',value:t?.department},
       {name:'class_ids',label:'Classrooms',type:'checks',options:c.classrooms.map(x=>[x.id,x.name]),value:t?.class_ids||[]},...(t?[]:[{name:'password',label:'Password (optional)',type:'text',hint:'Leave empty to auto-generate'}])],
      onSubmit:async v=>{const r=await API.post('admin/user_save',{...v,id:t?.id||0,role:'teacher'});closeModal(true);await draw();stagger();if(r.temp_password)showSecret('Teacher account created',[['Username',r.username],['Temporary password',r.temp_password]]);else toast('Saved ✔')}});
    $('#new-t').onclick=()=>form();
    document.querySelectorAll('[data-e]').forEach(b=>b.onclick=()=>form(d.teachers.find(x=>x.id==b.dataset.e)));
    document.querySelectorAll('[data-r]').forEach(b=>b.onclick=async()=>{if(!await confirmBox('Reset this password?'))return;try{const r=await API.post('admin/reset_password',{id:+b.dataset.r});showSecret('Password reset',[['Temporary password',r.temp_password]])}catch(e){fail(e)}});
    document.querySelectorAll('[data-s]').forEach(b=>b.onclick=async()=>{try{await API.post('admin/user_status',{id:+b.dataset.s,status:b.dataset.st==='active'?'disabled':'active'});await draw();stagger()}catch(e){fail(e)}});
    document.querySelectorAll('[data-x]').forEach(b=>b.onclick=async()=>{if(!await confirmBox('Delete this teacher? This cannot be undone.'))return;try{await API.post('admin/user_delete',{id:+b.dataset.x});toast('Deleted');await draw();stagger()}catch(e){fail(e)}});
  };
  await draw();
};

PAGES.students=async()=>{
  let q='',cid='',page=1;
  const cls=(await API.get('common/classrooms')).classrooms;
  const shell=()=>R(`<div class="section-head"><h2>Create and manage student accounts</h2><div class="btnrow"><button class="btn secondary" id="imp">⬆ Import CSV</button><button class="btn" id="new-s">＋ Add student</button></div></div><div id="s-stats"></div>
   <div class="card"><div class="section-head"><h2>All students</h2><div class="btnrow"><input id="q" placeholder="Search name / reg no..." style="background:#07041a;border:2px solid var(--line);padding:10px;color:#fff"><select id="cf" style="background:#1c1340;color:#fff;border:2px solid var(--line);padding:10px"><option value="">All classrooms</option>${cls.map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></div></div><div id="s-table"></div></div>`);
  const load=async()=>{
    const d=await API.get('admin/students',{q,classroom_id:cid,page});
    $('#s-stats').innerHTML=`<div class="grid stats"><div class="card"><div class="stat-label">TOTAL</div><div class="stat-value">${d.all}</div></div><div class="card"><div class="stat-label">ACTIVE</div><div class="stat-value">${d.active}</div></div><div class="card"><div class="stat-label">CLASSROOMS</div><div class="stat-value">${d.classrooms}</div></div><div class="card"><div class="stat-label">SHOWING</div><div class="stat-value">${d.total}</div></div></div>`;
    const pages=Math.max(1,Math.ceil(d.total/d.per));
    $('#s-table').innerHTML=`<div class="table-wrap"><table class="table"><thead><tr><th>REG NO</th><th>NAME</th><th>CLASSROOM</th><th>XP</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>
     ${d.students.map(s=>`<tr><td>${esc(s.reg_no||s.username)}</td><td>${esc(s.name)}</td><td>${esc(s.classroom||'—')}</td><td>${s.xp.toLocaleString?s.xp.toLocaleString():s.xp}</td><td><span class="pill ${s.status==='active'?'green':'red'}">${s.status}</span></td>
     <td class="acts"><button class="btn secondary" data-e="${s.id}">Edit</button> <button class="btn ghost" data-r="${s.id}">Reset pw</button> <button class="btn ghost" data-s="${s.id}" data-st="${s.status}">${s.status==='active'?'Disable':'Enable'}</button> <button class="btn ghost" data-x="${s.id}">Delete</button></td></tr>`).join('')||'<tr><td colspan="6" class="muted">No students found.</td></tr>'}</tbody></table></div>
     <div class="btnrow" style="margin-top:12px;justify-content:center"><button class="btn secondary" id="pv" ${page<=1?'disabled':''}>‹ Prev</button><span class="muted" style="align-self:center">Page ${page} / ${pages}</span><button class="btn secondary" id="nx" ${page>=pages?'disabled':''}>Next ›</button></div>`;
    $('#pv').onclick=()=>{page--;load()};$('#nx').onclick=()=>{page++;load()};
    document.querySelectorAll('#s-table [data-e]').forEach(b=>b.onclick=()=>form(d.students.find(x=>x.id==b.dataset.e)));
    document.querySelectorAll('#s-table [data-r]').forEach(b=>b.onclick=async()=>{if(!await confirmBox('Reset this password?'))return;try{const r=await API.post('admin/reset_password',{id:+b.dataset.r});showSecret('Password reset',[['Temporary password',r.temp_password]])}catch(e){fail(e)}});
    document.querySelectorAll('#s-table [data-s]').forEach(b=>b.onclick=async()=>{try{await API.post('admin/user_status',{id:+b.dataset.s,status:b.dataset.st==='active'?'disabled':'active'});load()}catch(e){fail(e)}});
    document.querySelectorAll('#s-table [data-x]').forEach(b=>b.onclick=async()=>{if(!await confirmBox('Delete this student and all their progress?'))return;try{await API.post('admin/user_delete',{id:+b.dataset.x});toast('Deleted');load()}catch(e){fail(e)}});
  };
  const form=s=>formModal({title:s?'Edit student':'Add student',submit:s?'Save':'Create account',note:s?'':'A temporary password is generated. The student must change it at first login.',
    fields:[{name:'name',label:'Full name',req:1,value:s?.name},{name:'reg_no',label:'Register number',value:s?.reg_no,hint:'Used as the username if you leave username empty'},{name:'username',label:'Username',value:s?.username},{name:'email',label:'Email',value:s?.email},
     {name:'classroom_id',label:'Classroom',type:'select',options:[['','— none —'],...cls.map(c=>[c.id,c.name])],value:s?.classroom_id||''},...(s?[]:[{name:'password',label:'Password (optional)',hint:'Leave empty to auto-generate'}])],
    onSubmit:async v=>{const r=await API.post('admin/user_save',{...v,id:s?.id||0,role:'student'});closeModal(true);load();if(r.temp_password)showSecret('Student account created',[['Username',r.username],['Temporary password',r.temp_password]]);else toast('Saved ✔')}});
  const importer=()=>{
    const m=openModal(`<h2>Import students (CSV)</h2><p class="muted small">One student per line: <b>name, reg_no, classroom</b> (classroom name must match exactly; email optional as 4th column). A header row is fine.</p>
     <label class="btn secondary" style="display:block;text-align:center;cursor:pointer">📄 Choose CSV file<input type="file" accept=".csv,.txt" hidden id="imp-f"></label>
     <div class="field" style="margin-top:10px"><label>…or paste here</label><textarea id="imp-t" rows="8" placeholder="Karthik, CQ26001, II Computer · A&#10;Nivetha, CQ26002, II Computer · A"></textarea></div><div class="err" id="imp-err"></div><button class="btn" style="width:100%" id="imp-go">Create accounts</button>`,{wide:true});
    m.querySelector('#imp-f').onchange=e=>{const f=e.target.files[0];if(!f)return;const r=new FileReader();r.onload=()=>{m.querySelector('#imp-t').value=r.result};r.readAsText(f)};
    m.querySelector('#imp-go').onclick=async()=>{
      const rows=m.querySelector('#imp-t').value.split(/\r?\n/).map(l=>l.split(',').map(x=>x.trim().replace(/^"|"$/g,''))).filter(r=>r[0]&&!/^name$/i.test(r[0])).map(r=>({name:r[0],reg_no:r[1]||'',classroom:r[2]||'',email:r[3]||''}));
      if(!rows.length){m.querySelector('#imp-err').textContent='Nothing to import';return}
      const b=m.querySelector('#imp-go');b.disabled=true;b.textContent='Creating...';
      try{const r=await API.post('admin/students_import',{rows});closeModal(true);load();sfx.win();
        const mm=openModal(`<h2>${r.created.length} accounts created</h2>${r.errors.length?`<div class="err" style="white-space:pre-line">${esc(r.errors.slice(0,15).join('\n'))}</div>`:''}<p class="muted small">Download the login list now. Passwords are shown only once.</p><button class="btn" style="width:100%" id="dl-c" ${r.created.length?'':'disabled'}>⬇ Download credentials CSV</button>`);
        mm.querySelector('#dl-c').onclick=()=>downloadText('CodeQuest_new_students.csv','Name,Username,Temporary password\r\n'+r.created.map(c=>[c.name,c.username,c.temp_password].map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(',')).join('\r\n'))}
      catch(e){m.querySelector('#imp-err').textContent=e.message;b.disabled=false;b.textContent='Create accounts'}};
  };
  shell();await load();
  $('#new-s').onclick=()=>form();$('#imp').onclick=importer;
  $('#q').oninput=debounce(e=>{q=e.target.value;page=1;load()});$('#cf').onchange=e=>{cid=e.target.value;page=1;load()};
};

PAGES.classrooms=async()=>{
  const draw=async()=>{
    const d=await API.get('common/classrooms'),admin=ME.role==='admin';
    R(`<div class="section-head"><h2>Organize learning squads</h2>${admin?'<button class="btn" id="new-c">＋ Create Classroom</button>':''}</div>
     <div class="grid stats"><div class="card"><div class="stat-label">CLASSROOMS</div><div class="stat-value">${d.classrooms.length}</div></div><div class="card"><div class="stat-label">ACTIVE</div><div class="stat-value">${d.classrooms.filter(c=>c.status==='active').length}</div></div><div class="card"><div class="stat-label">MISSIONS</div><div class="stat-value">${d.assignments}</div></div><div class="card"><div class="stat-label">ENROLLED</div><div class="stat-value">${d.enrolled}</div></div></div>
     <div class="card"><div class="section-head"><h2>All classrooms</h2><input id="search" oninput="filterRows()" placeholder="Search..." style="max-width:220px;background:#07041a;border:2px solid var(--line);padding:10px;color:#fff"></div><div class="table-wrap"><table class="table"><thead><tr><th>CLASSROOM</th><th>YEAR</th><th>TEACHERS</th><th>STUDENTS</th><th>STATUS</th>${admin?'<th>ACTION</th>':''}</tr></thead><tbody>
     ${d.classrooms.map(c=>`<tr data-search><td>${esc(c.name)}<br><span class="muted small">${esc(c.department)}</span></td><td>${esc(c.year_label)}</td><td>${esc(c.teachers||'—')}</td><td>${c.students}</td><td><span class="pill ${c.status==='active'?'green':'yellow'}">${c.status}</span></td>${admin?`<td><button class="btn secondary" data-e="${c.id}">Manage</button> <button class="btn ghost" data-x="${c.id}">Delete</button></td>`:''}</tr>`).join('')||'<tr><td colspan="6" class="muted">No classrooms yet.</td></tr>'}</tbody></table></div></div>`);
    if(!admin)return;
    const form=c=>formModal({title:c?'Manage classroom':'Create classroom',submit:'Save',fields:[{name:'name',label:'Name',req:1,value:c?.name,placeholder:'II Computer · A'},{name:'year_label',label:'Academic year',value:c?.year_label,placeholder:'2026–27'},{name:'department',label:'Department',value:c?.department},
      {name:'status',label:'Status',type:'select',options:[['active','Active'],['archived','Archived']],value:c?.status||'active'},{name:'teacher_ids',label:'Teachers',type:'checks',options:d.teachers.map(t=>[t.id,t.name]),value:c?.teacher_ids||[]}],
      onSubmit:async v=>{await API.post('admin/classroom_save',{...v,id:c?.id||0});closeModal(true);toast('Saved ✔');sfx.win();await draw();stagger()}});
    $('#new-c').onclick=()=>form();
    document.querySelectorAll('[data-e]').forEach(b=>b.onclick=()=>form(d.classrooms.find(x=>x.id==b.dataset.e)));
    document.querySelectorAll('[data-x]').forEach(b=>b.onclick=async()=>{if(!await confirmBox('Delete this classroom and its missions? Students stay but lose their classroom.'))return;try{await API.post('admin/classroom_delete',{id:+b.dataset.x});toast('Deleted');await draw();stagger()}catch(e){fail(e)}});
  };
  await draw();
};

PAGES.reports=async()=>{
  const d=await API.get('common/reports');
  R(`<div class="grid stats"><div class="card"><div class="stat-label">COMPLETION</div><div class="stat-value">${d.completion}%</div><div class="muted small">Missions solved</div></div><div class="card"><div class="stat-label">AVG STUDENT XP</div><div class="stat-value">${d.avg_xp.toLocaleString()}</div></div><div class="card"><div class="stat-label">MISSIONS</div><div class="stat-value">${d.tasks}</div></div><div class="card"><div class="stat-label">SUBMISSIONS</div><div class="stat-value">${d.submissions}</div></div></div>
   <div class="grid content-grid"><section><div class="section-head"><h2>Weekly activity</h2><span class="muted small">XP events</span></div><div class="card">${bars(d.week)}</div></section>
   <aside><div class="section-head"><h2>Download</h2></div><div class="card"><div class="btnrow"><a class="btn" style="flex:1;text-align:center" href="api/index.php?r=common/report_csv">⬇ Download CSV</a><button class="btn secondary" style="flex:1" onclick="window.print()">🖨 Print / PDF</button></div><p class="muted small" style="margin-top:8px">CSV opens in Excel. Includes XP, level, streak and solved counts for every student.</p></div>
   <div class="section-head"><h2>Class completion</h2></div><div class="card">${d.classes.map(c=>`<div style="display:flex;justify-content:space-between;margin-top:12px"><strong>${esc(c.name)}</strong><b>${c.completion}%</b></div><div class="progress"><span style="width:${c.completion}%"></span></div>`).join('')||'<p class="muted">No classrooms.</p>'}</div>
   ${d.departments.length?`<div class="section-head"><h2>By department</h2></div><div class="card">${d.departments.map(x=>`<div class="task"><div><strong>${esc(x.name)}</strong><p>${x.classes} classes</p></div><span class="pill green">${x.completion}%</span></div>`).join('')}</div>`:''}</aside></div>`);
  bindBars(d.week);
};
