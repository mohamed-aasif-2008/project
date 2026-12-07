/* Interview page: per-language question bank (25 each) loaded from the database. */
(()=>{
  const LN={c:{n:'C',ico:'🇨'},cpp:{n:'C++',ico:'➕'},py:{n:'Python',ico:'🐍'},java:{n:'Java',ico:'☕'}};
  const TAGS={c:'Pointers, bits, strings and memory',cpp:'STL, classes and algorithms',py:'Pythonic tricks and data structures',java:'OOP, collections and exceptions'};
  const LV={EASY:'green',MEDIUM:'yellow',HARD:'red'};
  let lang=localStorage.cq_iv_lang||'py',diff='ALL',data=null;
  if(!LN[lang])lang='py';

  async function load(){data=await API.get('interview/list',{lang})}

  function list(){
    const root=$('#content');const qs=data.questions,sum=data.summary,cur=sum[lang]||{total:0,solved:0,xp:0,xp_total:0};
    const tabs=Object.keys(LN).map(k=>`<button class="${k===lang?'sel':''}" data-lang="${k}">${LN[k].ico} ${LN[k].n} · ${(sum[k]||{solved:0}).solved}/${(sum[k]||{total:25}).total}</button>`).join('');
    const dt=['ALL','EASY','MEDIUM','HARD'].map(k=>`<button class="${k===diff?'sel':''}" data-diff="${k}">${k}</button>`).join('');
    const rows=qs.filter(q=>diff==='ALL'||q.level===diff).map(q=>`<div class="task" data-search><div><strong>${q.pos}. ${esc(q.title)}</strong><p>${esc(q.description)}</p></div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:flex-end"><span class="pill ${LV[q.level]}">${q.level}</span><span class="pill yellow">+${q.xp} XP</span>
      <button class="btn ${q.solved?'done':''}" data-open="${q.id}">${q.solved?'✔ Solved':'Solve'}</button></div></div>`).join('');
    const next=qs.find(q=>!q.solved);
    const lv=l=>`${qs.filter(q=>q.level===l&&q.solved).length}/${qs.filter(q=>q.level===l).length}`;
    root.innerHTML=`<div class="hero"><div class="eyebrow">INTERVIEW PREP</div><h2>Crack it in ${LN[lang].n}.</h2><p>${TAGS[lang]} · ${cur.total} questions · XP only once per question.</p>${next?`<button class="btn secondary" data-open="${next.id}">▶ Next unsolved</button>`:'<span class="pill green">All cleared! 🏆</span>'}</div>
     <div class="tabs" style="margin-bottom:14px">${tabs}</div>
     <div class="grid stats"><div class="card"><div class="stat-label">SOLVED</div><div class="stat-value">${cur.solved}/${cur.total}</div><div class="progress"><span style="width:${cur.total?cur.solved/cur.total*100:0}%"></span></div></div>
      <div class="card"><div class="stat-label">XP EARNED (${LN[lang].n})</div><div class="stat-value">${cur.xp.toLocaleString()}</div><div class="muted small">of ${cur.xp_total.toLocaleString()} XP</div></div>
      <div class="card"><div class="stat-label">EASY / MED / HARD</div><div class="stat-value" style="font-size:24px">${lv('EASY')} · ${lv('MEDIUM')} · ${lv('HARD')}</div></div></div>
     <div class="section-head"><div class="tabs">${dt}</div><input id="search" placeholder="🔍 Search question" oninput="filterRows()" style="padding:8px 12px;background:#07041a;border:2px solid var(--line);color:#fff"></div>
     <div class="card">${rows||'<p class="muted">No questions here.</p>'}</div>`;
    root.querySelectorAll('[data-lang]').forEach(b=>b.onclick=async()=>{lang=b.dataset.lang;localStorage.cq_iv_lang=lang;diff='ALL';sfx.select();await load();list();stagger()});
    root.querySelectorAll('[data-diff]').forEach(b=>b.onclick=()=>{diff=b.dataset.diff;sfx.click();list()});
    root.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>openQ(+b.dataset.open));
    stagger();
  }

  async function openQ(id){
    sfx.select();window.scrollTo(0,0);
    const q=await API.get('interview/get',{id}).catch(e=>{fail(e);return null});if(!q)return;
    const qs=data.questions,i=qs.findIndex(x=>x.id===id);
    await Arena.open($('#content'),{context:'interview',id:q.id,title:`${q.pos}. ${q.title}`,level:q.level,tag:`${LN[q.lang].n.toUpperCase()} · ${q.level}`,xp:q.xp,
      description:q.description,input_format:q.input_format,samples:q.samples,languages:[q.lang],lang:q.lang,solved:q.solved,
      onBack:async()=>{await load();list()},backLabel:'All questions',
      nav:`<button class="btn secondary" id="iv-prev" ${i<=0?'disabled':''}>‹ Prev</button><button class="btn secondary" id="iv-next" ${i>=qs.length-1?'disabled':''}>Next ›</button>`,
      onSolved:()=>{const x=qs[i];if(x)x.solved=true}});
    const p=$('#iv-prev'),n=$('#iv-next');
    if(p)p.onclick=()=>qs[i-1]&&openQ(qs[i-1].id);if(n)n.onclick=()=>qs[i+1]&&openQ(qs[i+1].id);
  }

  PAGES.interview=async()=>{await load();list()};
})();
