/* Coding arena shared by Missions (assignments) and Interview questions.
   Arena.open(root, cfg) draws the editor + brief + battle log and talks to judge/run & judge/submit. */
const Arena=(()=>{
  const LANGS={c:{n:'C',file:'main.c'},cpp:{n:'C++',file:'main.cpp'},py:{n:'Python 3',file:'main.py'},java:{n:'Java',file:'Main.java'}};
  let ed=null, offs=[];
  const KIND={copy:'Copy',cut:'Cut',paste:'Paste',contextmenu:'The right-click menu',tab_switch:'Leaving this tab / minimising',drag:'Drag and drop'};

  function penaltyOverlay(xp){
    sfx.error();
    const d=document.createElement('div');d.className='penalty-overlay';
    d.innerHTML=`<div class="pen-box"><div class="pen-xp">−${xp} XP</div><h2>XP penalty applied</h2><p>We removed <b>${xp} XP</b> from your score because you kept using <b>cut, copy, paste</b> or leaving the test page while solving.</p><p class="muted small">Your teacher has been informed. Solve it on your own to keep your XP.</p><button class="btn" onclick="this.closest('.penalty-overlay').remove()">I understand</button></div>`;
    document.body.appendChild(d);
  }

  /* Integrity guard: blocks cut/copy/paste/right-click/drag inside the arena and records tab switches.
     Every attempt is reported to the server (3 = teacher alert, 6 = -100 XP). */
  function guard(root,cfg,isSolved){
    const last={},opened=Date.now();
    const banner=root.querySelector('#ar-guard');
    const report=async kind=>{
      const now=Date.now();if(last[kind]&&now-last[kind]<1200)return;last[kind]=now;
      if(isSolved()){toast('🔒 '+KIND[kind]+' is disabled here',true);sfx.error();return}
      sfx.error();
      try{
        const r=await API.post('integrity/report',{context:cfg.context,id:cfg.id,kind});
        if(r.ignored)return;
        banner.classList.add('hit');banner.innerHTML=`⚠ <b>Warning ${r.count}/${r.penalty_at}</b> · ${KIND[kind]} is not allowed in the test. ${r.count<r.alert_at?`At ${r.alert_at} warnings your teacher is alerted, at ${r.penalty_at} you lose 100 XP.`:r.count<r.penalty_at?'Your teacher has been alerted. At '+r.penalty_at+' warnings you lose 100 XP.':'Penalty applied.'}`;
        if(r.alerted)toast('⚠ Your teacher has been alerted about repeated cut/copy/paste attempts.',true);
        else toast(`🔒 ${KIND[kind]} is disabled · warning ${r.count}/${r.penalty_at}`,true);
        if(r.user)setUser(r.user);
        if(r.penalty)penaltyOverlay(r.penalty);
      }catch(e){toast('🔒 '+KIND[kind]+' is disabled',true)}
    };
    const stop=(e,kind)=>{e.preventDefault();e.stopPropagation();report(kind)};
    const on=(t,ev,fn,cap=true)=>{t.addEventListener(ev,fn,cap);offs.push(()=>t.removeEventListener(ev,fn,cap))};
    ['copy','cut','paste'].forEach(k=>on(root,k,e=>stop(e,k)));
    on(root,'contextmenu',e=>stop(e,'contextmenu'));
    on(root,'dragstart',e=>stop(e,'drag'));on(root,'drop',e=>stop(e,'drag'));
    on(root,'beforeinput',e=>{if(e.inputType==='insertFromPaste'||e.inputType==='insertFromDrop')stop(e,'paste');else if(e.inputType==='deleteByCut')stop(e,'cut')});
    on(root,'keydown',e=>{
      const k=(e.key||'').toLowerCase(),mod=e.ctrlKey||e.metaKey;
      if(mod&&k==='c'||mod&&k==='insert')stop(e,'copy');
      else if(mod&&k==='x'||e.shiftKey&&k==='delete')stop(e,'cut');
      else if(mod&&k==='v'||e.shiftKey&&k==='insert')stop(e,'paste');
    });
    /* leaving the page: a browser cannot stop minimising, but it can detect it */
    const away=()=>{if(Date.now()-opened>800)report('tab_switch')};
    on(document,'visibilitychange',()=>{if(document.hidden)away()},false);
    on(window,'blur',away,false);
  }

  function starter(lang,title,fmt){
    const h=`${title}\nInput: ${fmt||'see the task'}`;
    if(lang==='py')return '# '+h.replace(/\n/g,'\n# ')+'\n\ndef solve():\n    line = input().strip()\n    # TODO: solve and print the answer\n    print(line)\n\nsolve()\n';
    if(lang==='c')return '#include <stdio.h>\n\n/* '+h.replace(/\n/g,'\n   ')+' */\nint main(void) {\n    /* TODO: read input with scanf, print the answer */\n    return 0;\n}\n';
    if(lang==='cpp')return '#include <bits/stdc++.h>\nusing namespace std;\n\n// '+h.replace(/\n/g,'\n// ')+'\nint main() {\n    // TODO: read input with cin, print the answer\n    return 0;\n}\n';
    return 'import java.util.*;\n\n// '+h.replace(/\n/g,'\n// ')+'\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        // TODO: read input, print the answer\n    }\n}\n';
  }
  const br=s=>esc(s).replace(/\n/g,'<br>');

  async function open(root,cfg){
    if(ed){try{ed.dispose()}catch(e){} ed=null}
    offs.forEach(f=>f());offs=[];
    let lang=cfg.lang||cfg.languages[0],solved=!!cfg.solved,busy=false;
    const dk=l=>`cq_draft_${ME.id}_${cfg.context}_${cfg.id}_${l}`;
    const code0=l=>localStorage[dk(l)]??(l===cfg.lastLang&&cfg.lastCode?cfg.lastCode:(cfg.starter_code&&cfg.languages.length===1?cfg.starter_code:starter(l,cfg.title,cfg.input_format)));
    const lvl={EASY:'green',MEDIUM:'yellow',HARD:'red'}[cfg.level]||'';
    const samples=(cfg.samples||[]).map(s=>`<strong>Sample input</strong><div class="terminal" style="min-height:0;margin:6px 0 10px">${br(s.stdin)}</div><strong>Sample output</strong><div class="terminal" style="min-height:0;margin:6px 0 10px">${br(s.expected)}</div>`).join('');
    root.innerHTML=`<div class="section-head" style="margin-top:0"><div>${cfg.onBack?`<button class="btn ghost" id="ar-back">← ${esc(cfg.backLabel||'Back')}</button>`:''}<div style="margin-top:${cfg.onBack?12:0}px"><span class="pill ${lvl}">${esc(cfg.tag||cfg.level)}</span> <span class="pill yellow">+${cfg.xp} XP</span></div><h2 style="margin-top:10px">${esc(cfg.title)}</h2></div>
     <div class="btnrow">${cfg.nav||''}<select id="ar-lang" ${cfg.languages.length===1?'disabled':''} style="background:#1c1340;color:#fff;border:2px solid var(--line);padding:10px">${cfg.languages.map(l=>`<option value="${l}" ${l===lang?'selected':''}>${LANGS[l].n}</option>`).join('')}</select></div></div>
     <div class="status-banner" id="ar-banner" style="display:${solved?'block':'none'}">✔ Solved. XP is awarded only once. You can still practise here.</div>
     <div class="editor-layout"><section><div class="editor"><div class="editor-top"><span id="ar-file">⌘ ${LANGS[lang].file}</span><span id="ar-kind">EDITOR</span></div><div id="ar-ed" class="ar-ed"></div></div>
      <div class="btnrow" style="margin-top:12px"><button class="btn green" id="ar-run">▶ Run</button><button class="btn ${solved?'done':''}" id="ar-sub">${solved?'✔ Solved · Submit again':'✓ Submit'}</button><button class="btn secondary" id="ar-reset">↺ Reset</button><button class="btn ghost" id="ar-cin">⌨ Custom input</button></div>
      <textarea id="ar-stdin" rows="3" hidden placeholder="Type your own input here, then press Run" style="margin-top:10px;width:100%"></textarea>
      <div class="guard-banner" id="ar-guard">🔒 <b>Test mode:</b> cut, copy, paste, right-click and leaving this tab are blocked and recorded. 3 warnings alert your teacher · 6 warnings cost 100 XP.</div>
      <p class="muted small" style="margin-top:8px"><span class="kbd">Ctrl</span> + <span class="kbd">Enter</span> run · Run uses the sample input · Submit checks all hidden tests · XP only once</p></section>
      <aside><div class="card"><div class="eyebrow">MISSION BRIEF</div><p class="muted" style="margin:8px 0">${br(cfg.description||'')}</p>${cfg.input_format?`<p class="small"><b>Input:</b> ${esc(cfg.input_format)}</p>`:''}${samples}</div>
      <div class="section-head"><h2>Battle log</h2></div><div class="terminal" id="ar-out">Run your code to see the result...</div></aside></div>`;
    const out=root.querySelector('#ar-out'),runB=root.querySelector('#ar-run'),subB=root.querySelector('#ar-sub');
    if(cfg.onBack)root.querySelector('#ar-back').onclick=cfg.onBack;
    const setBusy=(b,t)=>{busy=b;runB.disabled=subB.disabled=b;if(b)out.textContent=t};

    async function run(){
      if(busy)return;const code=ed.get();if(!code.trim()){toast('Write some code first',true);return}
      const cin=root.querySelector('#ar-stdin');setBusy(true,'⏳ Charging attack...');sfx.click();
      try{
        const r=await API.post('judge/run',{context:cfg.context,id:cfg.id,language:lang,code,stdin:(!cin.hidden&&cin.value!=='')?cin.value:undefined});
        let t=(r.ok?'✅ ':'❌ ')+r.status+(r.time?'  ·  '+r.time+'s':'')+'\n';
        if(r.error)t+='\n'+r.error+'\n';
        if(r.ok)t+='\nOutput:\n'+(r.stdout||'(no output)');
        if(r.expected!==undefined)t+='\n\n'+(r.match?'🎯 Matches the sample output!':'⚠ Sample expects:\n'+r.expected);
        out.textContent=t;r.ok&&(r.match!==false)?sfx.select():sfx.error();
      }catch(e){out.textContent='⚠ '+e.message;sfx.error()}
      setBusy(false);
    }
    async function submit(){
      if(busy)return;const code=ed.get();if(!code.trim()){toast('Write some code first',true);return}
      setBusy(true,'⏳ Testing against all cases...');
      try{
        const r=await API.post('judge/submit',{context:cfg.context,id:cfg.id,language:lang,code});
        let t=r.all_ok?`🏆 ALL TESTS PASSED (${r.passed}/${r.total})\n`:`❌ ${r.passed}/${r.total} tests passed\n`;
        if(r.compile_error)t+='\nCompile error:\n'+r.compile_error+'\n';
        else r.results.forEach(x=>{
          t+=`\n${x.ok?'✅':'❌'} Test ${x.n}${x.sample?' (sample)':' (hidden)'} — ${x.ok?'passed':x.status}`;
          if(!x.ok&&x.sample&&x.actual!==undefined)t+=`\n   input: ${String(x.input).replace(/\n/g,' ⏎ ')}\n   expected: ${String(x.expected).replace(/\n/g,' ⏎ ')}\n   got: ${String(x.actual).replace(/\n/g,' ⏎ ')||'(nothing)'}`;
          if(!x.ok&&x.error)t+='\n   '+x.error.split('\n').slice(0,4).join('\n   ');
        });
        if(r.xp_awarded>0){t+=`\n\n⭐ +${r.xp_awarded} XP earned (one time only)`;setUser(r.user);xpPop(r.xp_awarded);solved=true;
          root.querySelector('#ar-banner').style.display='block';subB.classList.add('done');subB.textContent='✔ Solved · Submit again';cfg.onSolved&&cfg.onSolved()}
        else if(r.all_ok&&r.already_solved){t+='\n\nAlready solved earlier. XP is given only once.';setUser(r.user);sfx.win()}
        else sfx.error();
        out.textContent=t;
      }catch(e){out.textContent='⚠ '+e.message;sfx.error()}
      setBusy(false);
    }
    guard(root,cfg,()=>solved);
    ed=await CQEditor.mount(root.querySelector('#ar-ed'),{language:lang,value:code0(lang),onRun:run,locked:true,
      onChange:debounce(v=>{localStorage[dk(lang)]=v},400)});
    root.querySelector('#ar-kind').textContent=ed.kind==='monaco'?'VS CODE EDITOR':'SIMPLE EDITOR';
    runB.onclick=run;subB.onclick=submit;
    root.querySelector('#ar-cin').onclick=()=>{const c=root.querySelector('#ar-stdin');c.hidden=!c.hidden;if(!c.hidden)c.focus()};
    root.querySelector('#ar-reset').onclick=async()=>{if(!await confirmBox('Reset your code to the starting template?'))return;localStorage.removeItem(dk(lang));ed.set(starter(lang,cfg.title,cfg.input_format));toast('Code reset')};
    root.querySelector('#ar-lang').onchange=e=>{lang=e.target.value;ed.setLang(lang);ed.set(code0(lang));root.querySelector('#ar-file').textContent='⌘ '+LANGS[lang].file;sfx.select()};
  }
  return {open,starter,LANGS};
})();
