function nookMeLink(){
 function add(){
  const nav=document.querySelector('nav[aria-label="Criar uma obra"]')
  if(!nav||nav.querySelector('a[href="/nookme"]'))return
  const a=document.createElement('a')
  a.href='/nookme'
  a.className=nav.querySelector('a')?.className||''
  a.style.gridColumn='1/-1'
  a.innerHTML='<strong class="text-base font-extrabold sm:text-xl">NookMe</strong><span class="text-sm leading-5 opacity-75">Guarde um universo só para você.</span>'
  nav.append(a)
 }
 add()
 new MutationObserver(()=>{if(location.pathname==='/escrever')add()}).observe(document.body,{subtree:true,childList:true})
}
