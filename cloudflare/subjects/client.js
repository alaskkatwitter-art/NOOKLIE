(()=>{
  if(window.nookSubjectsReady)return;
  window.nookSubjectsReady=true;
  const names=['Todos os assuntos','Ideias de escrita','Divulgação de histórias','Recomendações de leitura','Procurando histórias','Dicas e dúvidas de escrita','Trechos e spoilers','Discussões literárias','Fandoms','Interações e brincadeiras','Conversa livre'];
  const active=()=>{
    const n=Number(new URL(location.href).searchParams.get('assunto'));
    return location.pathname==='/feed'&&Number.isInteger(n)&&names[n]?n:0;
  };
  const cards=new Map(),raw=window.fetch.bind(window);
  const one=(selector,root=document)=>root.querySelector(selector);
  window.fetch=async(input,init)=>{
    const url=new URL(input instanceof Request?input.url:input,location.href);
    if(url.origin!==location.origin)return raw(input,init);
    const feed=url.pathname==='/api/feed';
    if(feed){mounted=true;schedule()}
    if(feed&&active()){
      url.searchParams.set('assunto',active());
      input=input instanceof Request?new Request(url,input):url.href;
    }
    const publishing=init?.method==='POST'&&/^\/api\/nook-posts(\/(attachments|nookreads|reposts))?$/.test(url.pathname);
    if(publishing){
      const editor=one('.nook-composer-feed[open] .ns-editor');
      const headers=new Headers(init.headers);
      if(editor&&headers.has('x-nookcare-attempt')){
        headers.set('x-feed-subject',editor.dataset.value);
        init={...init,headers};
      }
    }
    const r=await raw(input,init);
    if(r.ok&&(feed||publishing)){
      try{
        const data=await r.clone().json();
        if(data.subjectFailed)alert('Publicado, mas não foi possível salvar o assunto.');
        if(feed){
          for(const post of data.posts)if(names[post.subject])cards.set(post.id,[post.subject,data.canManageSubjects]);
          schedule();
        }
      }catch{}
    }
    return r;
  };
  function button(label,action,cls=''){
    const b=document.createElement('button');
    b.type='button';b.className='ns-button '+cls;b.textContent=label;
    b.onclick=e=>{e.stopPropagation();action()};
    return b;
  }
  function filter(n){
    const url=new URL(location.href);
    if(n)url.searchParams.set('assunto',n);else url.searchParams.delete('assunto');
    url.searchParams.delete('post');
    const state=history.state||{};
    history.replaceState({...state,nookFeed:{...state.nookFeed,pages:1}},'',url);
    window.scrollTo(0,0);
    location.reload();
  }
  function choose(value,apply,all=false,title='Assunto da publicação'){
    const d=document.createElement('dialog');
    d.className='ns-sheet';d.setAttribute('aria-label',title);
    const head=document.createElement('header');
    head.textContent=title;
    const close=button('×',()=>d.close());close.setAttribute('aria-label','Fechar');
    head.append(close);d.append(head);
    names.forEach((label,i)=>{
      if(!all&&!i)return;
      const option=button(label,()=>{d.close();apply(i)},'ns-option');
      option.setAttribute('aria-pressed',String(i===value));
      d.append(option);
    });
    d.onclose=()=>d.remove();
    d.onclick=e=>{if(e.target===d&&e.clientY<d.getBoundingClientRect().top)d.close()};
    document.body.append(d);d.showModal();
  }
  let mounted=false;
  function paint(){
    if(!mounted&&!one('.nook-composer-feed[open]'))return;
    const nav=one('.feed-timeline-tabs'),n=active();
    if(nav&&(!nav.nextElementSibling?.classList.contains('ns-bar')||nav.nextElementSibling.dataset.value!==String(n))){
      if(nav.nextElementSibling?.classList.contains('ns-bar'))nav.nextElementSibling.remove();
      const bar=document.createElement('div');bar.className='ns-bar';bar.dataset.value=n;
      const picker=button(names[n]+'  ▾',()=>choose(n,filter,true,'Filtrar por assunto'),'ns-pill');
      picker.setAttribute('aria-haspopup','dialog');bar.append(picker);
      if(n){
        const clear=button('×',()=>filter(0),'ns-clear');
        clear.setAttribute('aria-label','Limpar assunto');bar.append(clear);
      }
      nav.after(bar);
    }
    for(const field of document.querySelectorAll('.nook-composer-feed[open] .nook-composer-text')){
      if(one('.ns-editor',field.closest('dialog')))continue;
      const editor=button('',()=>choose(+editor.dataset.value,set),'ns-pill ns-editor');
      function set(i){editor.textContent=names[i]+'  ▾';editor.dataset.value=i;editor.setAttribute('aria-label','Assunto da publicação, '+names[i])}
      set(n||10);field.before(editor);
    }
    for(const link of document.querySelectorAll('.feed-post a[aria-label="Abrir publicação"]')){
      const id=new URL(link.href).searchParams.get('post'),record=cards.get(id);
      if(!record)continue;
      const [value,manage]=record,identity=one('.feed-post-identity',link.closest('article'));
      if(!identity)continue;
      const old=identity.nextElementSibling,key=id+'-'+value+'-'+manage;
      if(old?.dataset.subjectKey===key)continue;
      if(old?.dataset.subjectKey)old.remove();
      const row=document.createElement('div');row.dataset.subjectKey=key;row.className='ns-label';
      row.append(button(names[value],()=>filter(value)));
      if(manage)row.append(button('Editar assunto',()=>choose(value,async subject=>{
        if(subject===value)return;
        const r=await raw('/api/feed/assunto',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,subject})}).catch(()=>null);
        if(!r?.ok)return alert('Não foi possível alterar o assunto.');
        if(n)filter(n);else{cards.set(id,[subject,true]);paint()}
      },false,'Corrigir assunto'),'ns-edit'));
      identity.after(row);
    }
  }
  let pending=false;
  function schedule(){
    if(!pending){pending=true;requestAnimationFrame(()=>{pending=false;paint()})}
  }
  const css=document.createElement('style');
  css.textContent=`
  .ns-bar,.ns-label{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:8px 0}
  .ns-button{font:inherit;color:inherit;cursor:pointer;border:none;background:none;padding:0}
  .ns-bar .ns-pill,.ns-editor.ns-button,.ns-clear.ns-button{font-size:13px;font-weight:600;border-radius:24px;border:1px solid color-mix(in srgb,var(--ui-accent,#e578ac) 32%,transparent);color:var(--ui-accent,#e578ac);padding:8px 13px;max-width:100%;min-height:38px}
  .ns-editor{margin-bottom:10px}
  .ns-label .ns-button{font-size:12px;line-height:1.5;color:var(--ui-accent,#e578ac);padding:3px 0}
  .ns-label .ns-edit{color:inherit;opacity:.75;margin-left:auto}
  dialog.ns-sheet{position:fixed;inset:auto 0 0;margin:0 auto;padding:8px 16px calc(16px + env(safe-area-inset-bottom));width:min(100%,480px);box-sizing:border-box;max-width:100%;max-height:82dvh;overflow:auto;overscroll-behavior:contain;border:none;border-radius:24px 24px 0 0;background:var(--ui-surface,#241a23);color:var(--ui-text,inherit)}
  .ns-sheet::backdrop{background:#0008}
  .ns-sheet header,.ns-sheet .ns-option{display:flex;justify-content:space-between;align-items:center;min-height:46px;width:100%;padding:0 12px;box-sizing:border-box;font-size:15px;text-align:left;border-radius:12px}
  .ns-sheet header{font-weight:700;position:sticky;top:-8px;background:inherit}
  .ns-sheet header button{font-size:24px;width:40px;height:44px}
  .ns-sheet [aria-pressed=true],.ns-sheet .ns-option:hover{background:color-mix(in srgb,var(--ui-accent,#e578ac) 13%,transparent);color:var(--ui-accent,#e578ac)}
  .ns-sheet [aria-pressed=true]::after{content:'✓'}`;
  document.head.append(css);
  new MutationObserver(schedule).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['open','href']});
  schedule();
})();
