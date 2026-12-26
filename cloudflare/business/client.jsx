import {render} from 'preact'
import {useState,useEffect,useRef} from 'preact/hooks'
import CloudTools from '../../app/planos/reading-tools'
import SkyTools from '../../app/planos/writing-tools'
import CosmoTools from '../../app/planos/editorial-tools'
import AnimatedThemes from '../../app/planos/animated-themes'
import {plans,workspaces,sampleChapters} from '../../app/planos/plan-data'
const root=document.getElementById('root')
async function api(path,data){
 const r=await fetch('/nookbusiness/'+path,data?{method:'POST',headers:{'X-Business':root.dataset.owner,'Content-Type':'application/json'},body:JSON.stringify(data)}:{})
 if(!r.ok)throw Error(r.status===409?'Arquivo cheio. Remova uma cópia para salvar outra.':'Não foi possível concluir. Confira a sessão e o tamanho do arquivo.')
 return r.json()
}
function Business(){
 const [chapters,setChapters]=useState(sampleChapters),[tool,setTool]=useState('import'),panel=useRef(null)
 const [files,list]=useState([]),[msg,status]=useState(''),[report,show]=useState(null),[revision,reset]=useState(0)
 const activeWorkspace=workspaces.find(g=>g.tools.some(([id])=>id===tool)).tier
 const visibleWorkspaces=workspaces
 async function refresh(){list(await api('files'))}
 useEffect(()=>{refresh().catch(e=>status(e.message));api('report').then(show).catch(()=>show(false))},[])
 async function change(op,id){
  try{
   if(op==='open'){
    if(!confirm('Substituir os capítulos desta aba pela cópia salva?'))return
    setChapters(await api('files/'+id));reset(i=>i+1);setTool('review');status('Cópia aberta em Revisão em lote.');return
   }
   if(id&&!confirm('Excluir esta cópia permanentemente?'))return
   await api('files',id?{remove:id}:{chapters});status(id?'Cópia removida.':'Cópia salva.');await refresh()
  }catch(e){status(e.message)}
 }
 return <main className="plans-page">
 <a href="/">← Voltar ao Nooklie</a>
 <header className="plans-hero"><div className="plans-hero-content">
 <strong style={{color:'#f9da91'}}>EQUIPE OFICIAL · VIP</strong><h1>NookBusiness</h1>
 <p>Seu plano está ativo e é gratuito enquanto você fizer parte da equipe. Obrigada por fazer o Nooklie acontecer.</p>
 <a className="plans-button plans-button--primary" href="#studio">Abrir ferramentas</a> <a className="plans-button" href="#temas-animados">Temas animados</a></div></header>
 <section className="plans-section"><h2>Suas obras nos últimos 30 dias</h2>
 <p>Contamos cada pessoa uma vez por obra e excluímos suas próprias visitas.</p>
 {report===null?'Carregando…':report===false?'Relatório indisponível.':!report.length?'Você ainda não tem obras para acompanhar.':report.map((r,i)=><p key={i}><b>{r.title}</b><br/>{r.views} visitantes · {r.readers} leitores · {r.days} dias com leitura</p>)}</section>
 <section className="plans-section" id="studio"><h2>Arquivo privado</h2>
 <p>Guarde até 50 versões de até 500 KB cada. Importe e aplique seu texto no editor antes de salvar. A cópia guarda os capítulos, sem alterar a obra publicada.</p>
 <button className="plans-button" onClick={()=>change('save')}>Salvar cópia de “{chapters[0]?.title}”</button>
 <p role="status">{msg}</p>
 {files.map(f=><p key={f.id}>{f.title} · {f.created} UTC <button className="plans-button" onClick={()=>change('open',f.id)}>Abrir</button> <button className="plans-button" onClick={()=>change('remove',f.id)}>Excluir</button></p>)}
 <h2>Ferramentas em acesso antecipado</h2>
 <p>O laboratório começa com exemplos. Use a importação para revisar e exportar seus textos. As estantes, os alertas, o relatório de exemplo, os convites, as aprovações e a publicação são simulações. Salve os capítulos acima antes de sair.</p>
 <div key={revision}>
          <div className="plans-studio">
            <nav aria-label="Ferramentas disponíveis no teste" className="plans-tools">
              {visibleWorkspaces.map(group => <div key={group.tier}>
                <p>{plans[group.tier].name}</p>
                {group.tools.map(([id, label]) => <button type="button" key={id} aria-pressed={tool === id} onClick={() => {
                  setTool(id);
                  requestAnimationFrame(() => { panel.current?.focus(); panel.current?.scrollIntoView({ block: 'nearest' }); });
                }}>{label}</button>)}
              </div>)}
            </nav>
            <section className="plans-work" aria-labelledby="tool-heading">
              <h3 id="tool-heading" ref={panel} tabIndex={-1}>{visibleWorkspaces.flatMap(group => [...group.tools]).find(([id]) => id === tool)?.[1]}</h3>
              {visibleWorkspaces.some(group => group.tier === 'cloud') &&
                <div hidden={activeWorkspace !== 'cloud'}><CloudTools tool={tool} /></div>}
              {visibleWorkspaces.some(group => group.tier === 'sky') &&
                <div hidden={activeWorkspace !== 'sky'}><SkyTools tool={tool} chapters={chapters} setChapters={setChapters} /></div>}
              {visibleWorkspaces.some(group => group.tier === 'cosmo') &&
                <div hidden={activeWorkspace !== 'cosmo'}><CosmoTools tool={tool} chapters={chapters} /></div>}
            </section>
          </div>
 </div></section><AnimatedThemes/><section className="plans-section"><h2>Suporte NookBusiness</h2>
 <form onSubmit={async e=>{e.preventDefault();const form=e.currentTarget,data=new FormData(form);data.set('category','bug');data.set('subject','[NookBusiness] Suporte técnico');try{if(!(await fetch('/api/support',{method:'POST',body:data})).ok)throw Error();form.reset();alert('Enviado. Acompanhe na Ouvidoria.')}catch{alert('Falha ao enviar. Use a Ouvidoria.')}}}>
 <textarea name="details" required minLength={10} maxLength={4500} placeholder="Descreva o problema técnico" /><button className="plans-button">Enviar à equipe</button> <a href="/ouvidoria">Acompanhar chamados</a></form></section></main>
}
render(<Business/>,root)
