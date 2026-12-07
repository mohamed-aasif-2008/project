/* CodeQuest editor: Monaco (VS Code editor) with an automatic plain-textarea fallback.
   Monaco is loaded from the jsDelivr CDN. If the CDN is blocked/offline the textarea editor is used,
   so coding never stops working. */
const CQEditor=(()=>{
  const VER='0.45.0', BASE='https://cdn.jsdelivr.net/npm/monaco-editor@'+VER+'/min';
  const MLANG={c:'c',cpp:'cpp',py:'python',java:'java'};
  let loading=null;

  function load(){
    if(loading) return loading;
    loading=new Promise((res,rej)=>{
      const timer=setTimeout(()=>rej(new Error('Monaco load timeout')),9000);
      window.MonacoEnvironment={getWorkerUrl:()=>URL.createObjectURL(new Blob(
        [`self.MonacoEnvironment={baseUrl:'${BASE}/'};importScripts('${BASE}/vs/base/worker/workerMain.js');`],{type:'text/javascript'}))};
      const s=document.createElement('script');
      s.src=BASE+'/vs/loader.js';
      s.onerror=()=>{clearTimeout(timer);rej(new Error('Monaco not reachable'))};
      s.onload=()=>{
        window.require.config({paths:{vs:BASE+'/vs'}});
        window.require(['vs/editor/editor.main'],()=>{
          clearTimeout(timer);
          monaco.editor.defineTheme('cq',{base:'vs-dark',inherit:true,rules:[],colors:{
            'editor.background':'#0d0824','editor.foreground':'#e8e6ff','editor.lineHighlightBackground':'#1c1340',
            'editorLineNumber.foreground':'#6c5fb0','editorLineNumber.activeForeground':'#19e3ff','editorCursor.foreground':'#ff7a1a',
            'editor.selectionBackground':'#ff7a1a55','editorGutter.background':'#0d0824'}});
          res(window.monaco);
        },e=>{clearTimeout(timer);rej(e)});
      };
      document.head.appendChild(s);
    });
    return loading;
  }

  /** mount(el,{language,value,onRun,onChange,height}) -> {get,set,setLang,focus,dispose,kind} */
  async function mount(el,o){
    el.innerHTML='<div class="muted" style="padding:20px">⏳ Loading editor...</div>';
    try{
      const m=await load(); el.innerHTML='';
      const ed=m.editor.create(el,{value:o.value||'',language:MLANG[o.language]||'plaintext',theme:'cq',automaticLayout:true,
        minimap:{enabled:false},fontSize:15,tabSize:4,insertSpaces:true,scrollBeyondLastLine:false,fontFamily:"Consolas,'Courier New',monospace",
        padding:{top:10},smoothScrolling:true,cursorBlinking:'smooth',renderLineHighlight:'all',
        contextmenu:!o.locked,dragAndDrop:!o.locked,quickSuggestions:true});
      if(o.onRun) ed.addCommand(m.KeyMod.CtrlCmd|m.KeyCode.Enter,o.onRun);
      if(o.onChange) ed.onDidChangeModelContent(()=>o.onChange(ed.getValue()));
      return {kind:'monaco',get:()=>ed.getValue(),set:v=>ed.setValue(v),
        setLang:l=>m.editor.setModelLanguage(ed.getModel(),MLANG[l]||'plaintext'),focus:()=>ed.focus(),dispose:()=>ed.dispose()};
    }catch(err){
      /* fallback: simple textarea editor */
      el.innerHTML='';
      const ta=document.createElement('textarea');
      ta.className='fallback-editor';ta.spellcheck=false;ta.value=o.value||'';
      ta.addEventListener('keydown',e=>{
        if(e.key==='Tab'){e.preventDefault();const s=ta.selectionStart;ta.setRangeText('    ',s,ta.selectionEnd,'end')}
        if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();o.onRun&&o.onRun()}});
      ta.addEventListener('input',()=>o.onChange&&o.onChange(ta.value));
      if(o.locked){ta.setAttribute('autocomplete','off');ta.setAttribute('autocorrect','off')}
      el.appendChild(ta);
      return {kind:'textarea',get:()=>ta.value,set:v=>{ta.value=v},setLang:()=>{},focus:()=>ta.focus(),dispose:()=>{}};
    }
  }
  return {mount};
})();
