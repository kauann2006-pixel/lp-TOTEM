/* Rastreio BSL: visitante, anúncio, etapas, scroll, tempo, vídeos e cliques.
   Envia eventos para a planilha (Apps Script) e eventos-chave para o Meta Pixel. */
(()=>{
const TRK = 'https://script.google.com/macros/s/AKfycbyDAGfg_WeW3i5JY9XMjlaIfyDHrEaqHDJRrfHUFiYq59LtfjGwUXRrvdJABcC-_oJI9Q/exec'; // URL do app da web do Apps Script (termina em /exec)
const PAGE = 'totem-p186';

const ls={g:k=>{try{return localStorage.getItem(k)}catch(e){return null}},s:(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}}};
const ss={g:k=>{try{return sessionStorage.getItem(k)}catch(e){return null}},s:(k,v)=>{try{sessionStorage.setItem(k,v)}catch(e){}}};
const rid=n=>{const a='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let s='';for(let i=0;i<n;i++)s+=a[Math.floor(Math.random()*a.length)];return s};

// Visitante (fica no aparelho) e sessão (cada visita)
let vid=ls.g('bsl_vid');if(!vid){vid=rid(6);ls.s('bsl_vid',vid)}
let sid=ss.g('bsl_sid');const novaSessao=!sid;if(!sid){sid=rid(8);ss.s('bsl_sid',sid)}

// Origem: parâmetros do anúncio. Guarda a primeira origem da sessão.
const q=new URLSearchParams(location.search);
let src=null;try{src=JSON.parse(ss.g('bsl_src')||'null')}catch(e){}
if(!src||q.get('utm_source')){
  src={s:q.get('utm_source')||(document.referrer&&!document.referrer.includes(location.host)?new URL(document.referrer).hostname:'direto'),
       c:q.get('utm_campaign')||'',t:q.get('utm_term')||'',a:q.get('utm_content')||'',id:q.get('ad_id')||'',
       pl:q.get('utm_placement')||'',fb:q.get('fbclid')?1:0};
  ss.s('bsl_src',JSON.stringify(src));
}
const disp=/iPhone|Android.+Mobile|Mobile/i.test(navigator.userAgent)?'celular':(/iPad|Tablet|Android/i.test(navigator.userAgent)?'tablet':'computador');
const t0=Date.now();let ativo=0,ultimo=Date.now(),visivel=!document.hidden;
const tempoAtivo=()=>Math.round((ativo+(visivel?Date.now()-ultimo:0))/1000);
document.addEventListener('visibilitychange',()=>{if(document.hidden){ativo+=Date.now()-ultimo;visivel=false;evt('pausa','',tempoAtivo());flush(true)}else{ultimo=Date.now();visivel=true}});

// Fila de envio
let fila=[];
function evt(e,etapa='',valor=''){
  fila.push([Date.now(),vid,sid,PAGE,e,etapa,String(valor).slice(0,120),src.s,src.c,src.t,src.a,src.id,src.pl,disp,tempoAtivo()]);
  if(fila.length>=8)flush();
}
function flush(fim){
  if(!fila.length||!TRK.startsWith('http'))return;
  const body=JSON.stringify(fila);fila=[];
  if(fim&&navigator.sendBeacon){navigator.sendBeacon(TRK,new Blob([body],{type:'text/plain'}));return}
  fetch(TRK,{method:'POST',body,headers:{'Content-Type':'text/plain'},keepalive:true,mode:'no-cors'}).catch(()=>{});
}
setInterval(()=>flush(),5000);
addEventListener('pagehide',()=>{evt('saida',maxEtapa,`scroll ${maxScroll}%`);flush(true)});

const px=(n,p)=>{try{if(window.fbq)fbq('trackCustom',n,Object.assign({anuncio:src.a,campanha:src.c},p||{}))}catch(e){}};

// 1) Entrada
evt(novaSessao?'entrou':'recarregou','',document.referrer?new URL(document.referrer).hostname:'');

// 2) Etapas da página (cada seção conta uma vez)
const NOMES=['01 Topo','02 Destaque','03 Para quem é','04 O que leva','05 Dobradiça','06 Resolução','07 GOB','08 Manutenção','09 Locais','10 Especificações','11 Oferta','12 Dúvidas','13 Final'];
const secs=[...document.querySelectorAll('main section, body > section, section')].filter((s,i,a)=>a.indexOf(s)===i);
let maxEtapa='',vistas=new Set();
const io=new IntersectionObserver(es=>es.forEach(x=>{
  if(!x.isIntersecting)return;const i=secs.indexOf(x.target);const n=NOMES[i]||('Seção '+(i+1));
  if(vistas.has(n))return;vistas.add(n);if(n>maxEtapa)maxEtapa=n;evt('etapa',n,secs.length?Math.round((i+1)/secs.length*100)+'%':'');
  if(n.startsWith('11'))px('ViuOferta');
}),{threshold:.35});
secs.forEach(s=>io.observe(s));

// 3) Profundidade de rolagem
let maxScroll=0;const marcos=[25,50,75,90];
addEventListener('scroll',()=>{const h=document.documentElement;const p=Math.round((h.scrollTop+innerHeight)/h.scrollHeight*100);
  if(p>maxScroll){maxScroll=Math.min(100,p);marcos.forEach(m=>{if(maxScroll>=m&&!marcos['f'+m]){marcos['f'+m]=1;evt('scroll','',m+'%');if(m===50)px('LeuMetade')}})}},{passive:true});

// 4) Tempo ativo na página
[10,30,60,120,300].forEach(s=>{const chk=setInterval(()=>{if(tempoAtivo()>=s){clearInterval(chk);evt('tempo','',s+'s');if(s===60)px('Engajou60s')}},1000)});

// 5) Vídeos assistidos até o fim
document.querySelectorAll('video').forEach(v=>{const n=(v.getAttribute('poster')||v.currentSrc||'video').split('/').pop().split('.')[0];
  v.addEventListener('ended',()=>evt('video_fim','',n),{once:true})});

// 6) Perguntas abertas, especificações e cliques
document.querySelectorAll('details').forEach(d=>d.addEventListener('toggle',()=>{if(d.open)evt('duvida','',(d.querySelector('summary')||d).textContent.trim())}));
const sb=document.getElementById('specBtn');if(sb)sb.addEventListener('click',()=>evt('abriu_specs'));
// Popup de contato: abriu o formulário, enviou nome/telefone, clicou no WhatsApp
document.querySelectorAll('.wa').forEach(a=>a.addEventListener('click',()=>{const sec=a.closest('section,.fab,footer');const i=secs.indexOf(sec);evt('abriu_form',NOMES[i]||(sec&&sec.className)||'',a.textContent.trim())}));
const mdf=document.getElementById('mdf');if(mdf)mdf.addEventListener('submit',()=>setTimeout(()=>{const md=document.getElementById('md');if(md&&md.classList.contains('s2')){evt('enviou_form');flush()}},50));
const mdwa=document.getElementById('mdwa');if(mdwa)mdwa.addEventListener('click',()=>{evt('clique_whats','popup');flush(true)});
document.querySelectorAll('a[href^="#"]').forEach(a=>{if(!a.classList.contains('wa'))a.addEventListener('click',()=>evt('clique_menu','',a.textContent.trim()))});
})();
