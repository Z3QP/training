// Anmeldung und Datenzugriff. Übergibt der App dieselbe kleine Schnittstelle, die sie auch vorher benutzt hat.
{
const $=i=>document.getElementById(i),{url,key}=window.APP_CONFIG,sb=supabase.createClient(url,key),KEEP='docs-v1';
let docs={},live=false,subs=[],who=null,started=false;
const snap=c=>({metadata:{fromCache:!live},docs:Object.entries(docs[c]||{}).map(([id,d])=>({id,data:()=>d}))});
const fire=c=>subs.filter(s=>!c||s[0]===c).forEach(([n,f])=>f(snap(n)));
const keep=()=>{try{localStorage.setItem(KEEP,JSON.stringify({who,docs}))}catch{}};
async function load(){const o={};for(let i=0;;i+=1000){const{data,error}=await sb.from('docs').select('col,id,data').order('col').order('id').range(i,i+999);if(error)throw error;for(const r of data)(o[r.col]??={})[r.id]=r.data;if(data.length<1000)break}docs=o;live=true;keep()}
let t;const reload=()=>{clearTimeout(t);t=setTimeout(()=>load().then(()=>started?fire():0,()=>{}),200)};
const ok=({error})=>{if(error)throw error};
const db={collection:c=>({onSnapshot:f=>{subs.push([c,f]);f(snap(c))}}),doc:p=>{const[col,id]=p.split('/');return{
 set:async data=>{ok(await sb.from('docs').upsert({col,id,data}));(docs[col]??={})[id]=data;keep();fire(col)},
 delete:async()=>{ok(await sb.from('docs').delete().eq('col',col).eq('id',id));if(docs[col])delete docs[col][id];keep();fire(col)}}}};
const downloads={save:async({filename,data})=>{const f=new File([data],filename,{type:'application/pdf'});
 if(matchMedia('(pointer:coarse)').matches&&navigator.canShare?.({files:[f]}))return navigator.share({files:[f]}).catch(e=>{throw e.name==='AbortError'?{code:'declined'}:e});
 const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),6e4)}};
const api={use:async n=>n==='db'?db:n==='user'?{isOwner:async()=>who==='a'}:n==='downloads'?downloads:null};
const show=x=>{$('login').hidden=x!=='login';$('app').hidden=x!=='app'};
function run(){if(started)return fire();const c=docs.config?.plan;if(!c)throw Error('config');started=true;show('app');startApp(c,api)}
async function enter(){let old;try{old=JSON.parse(localStorage.getItem(KEEP))}catch{}
 // Mit dem letzten Stand sofort starten, danach frisch laden
 if(old?.who&&old.docs?.config?.plan){who=old.who;docs=old.docs;run()}
 try{const{data,error}=await sb.from('members').select('person').maybeSingle();if(error)throw error;
  if(!data){await out();if(started)return location.reload();$('lm').textContent='Dieses Konto ist nicht für die App freigeschaltet.';return}
  const was=who,plan=JSON.stringify(docs.config?.plan);who=data.person;await load();if(started&&(was!==who||plan!==JSON.stringify(docs.config?.plan)))return location.reload();run()}
 catch(e){if(!started){show('login');$('lm').textContent=e.message==='config'?'Der Trainingsplan ist noch nicht eingespielt.':'Keine Verbindung. Versuch es gleich noch einmal.';return}}
 sb.channel('docs').on('postgres_changes',{event:'*',schema:'public',table:'docs'},reload).subscribe()}
const out=async()=>{localStorage.removeItem(KEEP);await sb.auth.signOut({scope:'local'})};
$('lf').onsubmit=async e=>{e.preventDefault();const b=$('lf').querySelector('button');b.disabled=true;$('lm').textContent='';
 const{error}=await sb.auth.signInWithPassword({email:$('l-m').value.trim(),password:$('l-p').value});b.disabled=false;
 if(error){$('lm').textContent=error.status===400?'E-Mail oder Passwort stimmt nicht.':'Anmelden geht gerade nicht. Versuch es gleich noch einmal.';return}$('l-p').value='';enter()};
$('pf').onsubmit=async e=>{e.preventDefault();const{error}=await sb.auth.updateUser({password:$('p-n').value});$('pm').textContent=error?'Das Passwort wurde nicht geändert. Nimm mindestens 10 Zeichen und ein anderes als bisher.':'Passwort geändert.';if(!error)$('p-n').value=''};
$('out').onclick=async()=>{await out();location.reload()};
addEventListener('visibilitychange',()=>{if(!document.hidden&&started)reload()});addEventListener('online',()=>started&&reload());
sb.auth.getSession().then(({data})=>data.session?enter():show('login'));
navigator.serviceWorker?.register('sw.js');
}
