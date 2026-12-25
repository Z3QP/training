// Plan-Logik, Ansichten und Rezepte. CFG ist das Dokument config/plan aus der Datenbank.
function startApp(CFG,claude){
const $=i=>document.getElementById(i),esc=v=>String(v).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const D=s=>new Date(s+'T12:00:00Z'),iso=d=>d.toISOString().slice(0,10),add=(s,n)=>{const d=D(s);d.setUTCDate(d.getUTCDate()+n);return iso(d)},diff=(a,b)=>Math.round((D(b)-D(a))/864e5);
const now=()=>{const d=new Date();return[d.getFullYear(),d.getMonth()+1,d.getDate()].map(x=>String(x).padStart(2,'0')).join('-')};
const WD=['Mo','Di','Mi','Do','Fr','Sa','So'],wd=s=>WD[(D(s).getUTCDay()+6)%7],dm=s=>+s.slice(8)+'.'+ +s.slice(5,7)+'.';
const START=CFG.start,END=CFG.end,mm=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0'),nf=n=>String(n).replace('.',',');
// Basisplan aus der Datenbank (config/plan) für Person a und b. reps Lauf: [Anzahl, Meter, Sekunden, Pause m], reps Rad: [Anzahl, Minuten]
const A=CFG.a;
const B=CFG.b;
const PLAN={a:[],b:[]};
A.forEach((w,i)=>{const d=add(START,i*7),x=(t,n,o)=>PLAN.a.push({id:`w${i+1}-a-${t}`,p:'a',date:add(d,n),...o});
x('di',1,{k:'rad',hard:!!(w[0].reps||w[0].test),...w[0]});x('mi',2,{k:'rudern',min:30,opt:1});x('do',3,{k:'lauf',hard:!!w[1].reps,...w[1]});x('sa',5,{k:'lauf',km:w[2],joint:1,key:1});x('so',6,{k:'rad',min:w[3],long:1,key:1})});
B.forEach((w,i)=>{const d=add(START,i*7),x=(t,n,o)=>PLAN.b.push({id:`w${i+1}-b-${t}`,p:'b',date:add(d,n),...o});
x('di',1,{k:'lauf',km:w[0]});x('mi',2,{k:'kraft',min:25});x('do',3,{k:'lauf',hard:!!(w[1].reps||w[1].test),...w[1]});x('sa',5,{k:'lauf',km:w[2],joint:1,key:1});x('so',6,{k:'rad',min:w[3]})});
const PH=CFG.ph;
let st={a:'Person 1',b:'Person 2',ftp:200},log={},ov={},bl={},db=null,ready=false,view='beide',ord=['b','a'],wk=0,flash='';
let wx=null;
// Wetter je Tag: Stundenwerte 8 bis 21 Uhr [Temperatur, gefühlt, Regen mm, Regen %, Böen, Wettercode] oder ein Tageswert als Objekt
const hrs=d=>{if(!wx?.days?.[d]||Date.now()-wx.at>36*36e5)return null;try{return JSON.parse(wx.days[d])}catch{return null}};
const judge=(H,from,n,ride)=>{const q=H.slice(from-8,from-8+n);if(!q.length)return null;const mx=i=>Math.max(...q.map(x=>x[i]??0)),mn=Math.min(...q.map(x=>x[0])),rain=q.reduce((v,x)=>v+(x[2]||0),0),c=q.map(x=>x[5]);
 const ice=c.some(x=>[56,57,66,67].includes(x))||mn<=1&&rain>0||c.some(x=>x>=71&&x<=77||x===85||x===86),bad=c.some(x=>x>=95)?'Gewitter':ice?'Schnee oder Glätte':rain>=2?'Starker Regen':mx(4)>=(ride?50:60)?'Sturmböen':ride&&mn<3?'Zu kalt fürs Rad':'';
 return{when:from+' bis '+(from+n)+' Uhr',from,rain,bad,t:q[0][0],hot:mx(1)>=27,gust:mx(4),score:(bad?100:0)+rain*5+Math.max(0,mx(1)-24)*3+Math.max(0,mx(4)-40)/5}};
const forecast=s=>{const H=hrs(s.date),ride=s.k==='rad';if(!H)return null;const we=D(s.date).getUTCDay()%6===0;
 if(!Array.isArray(H)){const t=we||ride?H.t:H.eve;return{when:'am Tag',t,rain:H.rain,gust:H.gust,hot:H.hot>=27,bad:H.storm?'Gewitter':H.ice||t<=1&&H.rain>0?'Schnee oder Glätte':H.rain>=5?'Starker Regen':H.gust>=(ride?50:60)?'Sturmböen':ride&&t<3?'Zu kalt fürs Rad':''}}
 const n=ride?Math.ceil(s.min/60)+1:2;if(!we&&!ride)return judge(H,19,2);const c=[];for(let f=9;f+n<=(ride?18:21);f++)c.push(judge(H,f,n,ride));return c.sort((x,y)=>x.score-y.score||Math.abs(x.from-13)-Math.abs(y.from-13))[0]||null};
const N=()=>({a:st.a,b:st.b,beide:'Beide'}),TY={reise:'Reise',urlaub:'Urlaub',leicht:'Leichte Tage',schmerz:'Schmerzen beim Laufen'},EQ={laufband:'Laufband',gewichte:'nur Gewichte',rudern:'Rudergerät',nichts:'kein Gym'};
const runKm=s=>s.reps?3.5+s.reps[0]*(s.reps[1]+s.reps[3])/1000:s.km||0;
const scale=(s,f)=>{if(s.reps)s.reps=[Math.max(2,Math.round(s.reps[0]*f)),...s.reps.slice(1)];if(s.km)s.km=Math.max(2,Math.round(s.km*f*2)/2);if(s.min)s.min=Math.max(15,Math.round(s.min*f/5)*5)};
const easy=s=>{if(s.k==='lauf'&&s.reps)s.km=Math.round(runKm(s)*2)/2;s.reps=s.test=s.str=null;s.hard=false};
const strength=(s,m,t)=>{s.k='kraft';s.min=m;s.km=s.reps=s.test=s.str=s.long=null;s.hard=false;s.joint=0;s.txt=t};
function build(p,BL){
 const list=PLAN[p].map(s=>({...s,orig:s.date})),blocks=Object.values(BL).filter(b=>b.who===p||b.who==='beide'),on=(d,t)=>blocks.find(b=>b.type===t&&b.from<=d&&d<=b.to);
 const free=(s,offs,week)=>offs.map(n=>add(s.date,n)).find(d=>d>=now()&&d>=START&&(!week||Math.floor(diff(START,d)/7)===Math.floor(diff(START,s.date)/7))&&!['reise','urlaub','schmerz'].some(t=>on(d,t))&&!list.some(o=>o!==s&&o.date===d&&!o.off&&!o.opt&&o.k!=='kraft')&&!(s.hard&&list.some(o=>o!==s&&o.hard&&!o.off&&Math.abs(diff(o.date,d))===1)));
 for(const s of list){const o=ov[s.id];if(o?.date){s.date=o.date;s.why='Von Hand verschoben von '+wd(s.orig)+' '+dm(s.orig)}if(o?.keep)s.keep=1}
 let hol={};
 for(const s of list){if(s.keep)continue;
  const l=log[s.id];
  if(l?.status==='missed'){const d=(s.key||s.hard)&&free(s,[1,2],0);if(d&&!l.again){s.why='Nicht geschafft am '+wd(s.date)+' '+dm(s.date)+', deshalb nachgeholt';s.date=d;s.retry=1}else{s.off=1;s.why='Nicht geschafft, wird nicht nachgeholt'}continue}
  if(l?.status==='done'&&l.date)s.date=l.date;
  const pain=on(s.date,'schmerz'),u=on(s.date,'urlaub'),r=on(s.date,'reise');
  if(u){const key=u.from+p;if(s.k==='lauf'&&(hol[key]=(hol[key]||0)+1)<=3){easy(s);s.km=Math.min(s.km,5);s.opt=1;s.joint=0;s.why='Urlaub: kurz und freiwillig'}else{s.off=1;s.why='Urlaub: entfällt'}continue}
  if(r){const from=s.date,d=(s.key||s.hard)&&!(r.eq==='rudern'&&s.k!=='rad')&&l?.status!=='done'&&free(s,[1,-1,2,-2],1);
   if(d){s.date=d;s.why='Reise: verschoben von '+wd(from)+' '+dm(from)}
   else if(r.eq==='laufband'){if(s.k==='lauf'){s.band=1;s.joint=0;s.why='Reise: auf dem Laufband'}else if(s.k==='rad'||s.k==='rudern'){easy(s);s.k='rad';s.gym=1;s.long=null;s.min=Math.min(s.min,45);s.why='Reise: im Hotel-Gym statt zu Hause'}else s.why='Reise: im Hotel-Gym'}
   else if(r.eq==='rudern'){if(s.k==='rad'){easy(s);s.k='rudern';s.long=null;s.min=Math.min(s.min,35);s.txt='Gleichmäßig und locker. Danach 10 bis 15 min mit dem eigenen Körpergewicht: Kniebeugen, Ausfallschritte, Liegestütze, Unterarmstütz.';s.why='Reise: Rudern statt Rad'}}
   else if(r.eq==='gewichte'){strength(s,35,CFG.gym);s.v='gym';s.why='Reise: Kraft statt Ausdauer'}
   else{s.v='zimmer';strength(s,20,'Auf dem Zimmer mit dem eigenen Körpergewicht: Kniebeugen, Ausfallschritte, Liegestütze, Unterarmstütz.');s.why='Reise: kurze Einheit ohne Gym'}
  }
  if(!r&&!pain&&(s.k==='lauf'||s.k==='rad'&&s.long)){const f=forecast(s),near=diff(now(),s.date),done=l?.status==='done',bad=done?l.wx:near>=0&&near<=2&&f?.bad;s.f=f;
   if(bad){s.wx=bad;if(s.k==='rad')s.wet=1;
    else if(s.p==='a'&&!s.hard&&list.some(o=>o!==s&&!o.off&&o.k==='rad'&&Math.abs(diff(o.date,s.date))===1)){easy(s);s.k='rudern';s.joint=0;s.min=35;s.km=null;s.txt='Gleichmäßig und locker, in ganzen Sätzen reden können. Danach 10 min Rumpf auf der Matte.';s.row=1}
    else if(s.p==='a'){const hard=s.hard,m=Math.min(60,Math.max(35,Math.round((s.km||8)*6.5/5)*5));easy(s);s.k='rad';s.joint=0;s.km=null;s.min=hard?55:m;if(hard){s.reps=[3,8];s.hard=true}}
    else{easy(s);s.k='rad';s.joint=0;s.km=null;s.min=45}
    s.why=bad+' in '+wx.place+': '+(s.wet?'auf dem Kickr statt draußen':s.row?'Rudern statt Laufen, weil am Tag davor oder danach schon Rad ansteht':'drinnen statt Laufen')}
   else if(!done&&near>=0&&near<=2&&f?.hot&&s.k==='lauf'){scale(s,.85);s.why='Hitze: etwas kürzer, langsamer laufen und Wasser mitnehmen'}}
  if((pain||on(s.date,'schmerz'))&&s.k==='lauf'){easy(s);s.k='rad';s.min=40;s.km=null;s.joint=0;s.band=0;s.why='Schmerzen: Rad oder Rudern statt Laufen'}
  if(on(s.date,'leicht')){easy(s);scale(s,.7);s.why='Leichte Tage: 30 % weniger, keine Intervalle'}
  const after=blocks.find(b=>b.type==='urlaub'&&diff(b.from,b.to)>=7&&s.date>b.to&&s.date<=add(b.to,7));
  if(after){scale(s,.7);s.why='Nach dem Urlaub: 70 % Umfang'}
 }
 races(list,p,BL);
 return list}
// Eigene Wettkämpfe liegen als Einträge vom Typ rennen bei den Reisen. Sie ersetzen die lange Einheit der Woche, davor wird es leichter, danach locker
function races(list,p,BL){for(const[id,z]of Object.entries(BL)){if(z.type!=='rennen'||z.who!==p&&z.who!=='beide')continue;
  const big=z.prio==='wichtig',far=z.km>=(z.k==='rad'?100:15),after=(big||far?2:1)+(far?2:0),sid='r'+id+'-'+p+'-re',free=s=>!s.race&&!s.off&&!s.keep&&log[s.id]?.status!=='done',why=(s,t)=>{s.why='Wettkampf '+z.name+': '+t;if(z.who!=='beide')s.joint=0};
  const L=list.filter(free),same=L.filter(s=>s.key&&s.k===z.k&&Math.abs(diff(s.date,z.from))<=3&&s.date!==z.from).sort((x,y)=>Math.abs(diff(x.date,z.from))-Math.abs(diff(y.date,z.from)))[0];
  for(const s of L){const d=diff(s.date,z.from);
   if(d===0){s.off=1;why(s,'entfällt')}
   else if(s===same){s.off=1;why(s,'ersetzt diese Einheit')}
   else if(d===1){if(big&&s.k!=='lauf'){s.off=1;why(s,'Ruhetag davor')}else{easy(s);s.long=null;scale(s,big?.5:.7);why(s,'am Tag davor nur kurz und locker')}}
   else if(big&&d>0&&d<=3){easy(s);scale(s,.6);why(s,'kurz und locker, damit du frisch bist')}
   else if(big&&d>3&&d<=7){scale(s,.8);why(s,'etwas weniger Umfang')}
   else if(d<0&&-d<=after){if(s.hard||s.long||s.k==='lauf'){easy(s);s.long=null;scale(s,.6);why(s,'danach locker erholen')}}}
  list.push({id:sid,p,k:z.k,date:z.from,orig:z.from,race:z,km:z.km,joint:0,off:log[sid]?.status==='missed'?1:0,why:log[sid]?.status==='missed'?'Nicht gestartet':''})}}
function both(BL=bl){const r={a:build('a',BL),b:build('b',BL)};for(const s of r.a)if(s.joint){const t=r.b.find(x=>x.id===s.id.replace('-a-','-b-'));if(!t.joint||t.date!==s.date||t.off||s.off||t.k!=='lauf'||s.k!=='lauf'||t.band||s.band)s.joint=t.joint=0}for(const t of r.b)if(t.joint&&!r.a.find(x=>x.id===t.id.replace('-b-','-a-')).joint)t.joint=0;return r}
function tell(s){if(s.race)return['Wettkampf: '+s.race.name,`${nf(s.km)} km ${s.k==='rad'?'Rad':'Laufen'}${s.race.who==='beide'?', ihr startet beide':''}.${s.race.goal?' Ziel: '+s.race.goal+'.':''}`+(s.k==='rad'?'':' Vorher 10 bis 15 min locker einlaufen.')];
 const w=(x,y)=>Math.round(st.ftp*x)+'–'+Math.round(st.ftp*y)+' W',a=s.p==='a',puls=CFG.hr[s.p],h=s.min>=75?mm(s.min)+' h':s.min+' min';
 if(s.k==='kraft')return[`Kraft, ${s.min} min`,s.txt||CFG.kraft];
 if(s.k==='rudern')return[`Rudern locker, ${s.min} min`,s.txt||'Vor der Arbeit, danach 10 min Rumpf auf der Matte.'];
 if(s.k==='lauf'){const b=s.band?' Laufband auf 1 % Steigung.':'';
  if(s.reps){const[n,m,t,r]=s.reps;return[`${s.band?'Laufband':'Bahn'}: ${n} × ${m} m`,`2 km einlaufen, ${n} × ${m} m in ${mm(t)} (${mm(Math.round(t/m*1000))}/km), dazwischen ${r} m ${a?'traben':'gehen'}, 1,5 km auslaufen.${b}`]}
  if(s.test)return['5-km-Test','1 km einlaufen, dann 5 km so schnell, wie du es gleichmäßig durchhältst. Zeit notieren.'+b];
  return[`${nf(s.km)} km locker${s.joint?' zusammen':''}`,(s.joint?`Das langsamere Tempo gibt den Takt vor, beide sollen in ganzen Sätzen reden können. Dein Puls bis ${puls}.`:`Puls bis ${puls}, Tempo egal.`)+(s.str?' Zum Schluss 4 × 20 s flott, dazwischen 1 min gehen.':'')+b]}
 if(s.test)return['FTP-Test, '+h,'20 min einfahren, 20 min so hart, wie du es gleichmäßig durchhältst, ausfahren. 95 % der Durchschnittsleistung ist dein neuer FTP.'];
 if(s.reps)return[`Kickr: ${s.reps[0]} × ${s.reps[1]} min zügig`,`Insgesamt ${h}. 15 min einfahren, ${s.reps[0]} × ${s.reps[1]} min bei 88–92 % (${w(.88,.92)}), dazwischen 5 min locker, ausfahren.`];
 return[`${a&&!s.gym?'Rad':'Rad oder Rudern'} locker, ${h}`,a?`60–70 % vom FTP (${w(.6,.7)}).${s.wet?' Auf dem Kickr.':s.long?' Bei trockenem Wetter draußen, sonst auf dem Kickr.':''}`:'Du kannst dich dabei gut unterhalten.']}
// Uhrzeit für Kalender und Wochenansicht: abends 19 Uhr, freiwilliges Rudern früh, am Wochenende tagsüber oder im besten Wetterfenster
const at=s=>{if(s.race)return s.race.time?+s.race.time.slice(0,2):10;const we=D(s.date).getUTCDay()%6===0,near=diff(now(),s.date);if(s.date.endsWith('-12-31'))return 14;if(we)return s.f?.from&&near>=0&&near<=2&&!s.wx?s.f.from:s.id.endsWith('-so')?10:11;return s.k==='rudern'&&s.opt?7:19};
const clk=s=>s.race?.time?s.race.time.replace(/^0/,''):at(s);
const weekOf=d=>Math.min(A.length-1,Math.max(0,Math.floor(diff(START,d)/7)));
// Rezepte. Zutat: [Name, Einheit, Gramm je Einheit, Regal, kcal, Kohlenhydrate, Eiweiß je 100 g]. Richtwerte, gerundet
const Z={hafer:['Haferflocken','g',1,2,370,59,13],drink:['Sojadrink','ml',1,1,38,2,3.3],jog:['Sojajoghurt natur','g',1,1,50,2,4],beer:['Beeren, tiefgekühlt','g',1,3,45,7,1],ban:['Bananen','',120,0,93,20,1],lein:['Leinsamen, geschrotet','EL',10,2,500,5,22],ahorn:['Ahornsirup','EL',20,2,265,67,0],mus:['Erdnussmus','EL',15,2,620,12,26],tofu:['Tofu natur','g',1,1,140,2,15],rtofu:['Räuchertofu','g',1,1,170,2,17],brot:['Vollkornbrot','Scheiben',50,2,220,40,8],papr:['Paprika','',150,0,35,6,1],zwie:['Zwiebeln','',80,0,35,6,1],knob:['Knoblauchzehen','',4,0,140,28,6],ingw:['Ingwer','g',1,0,60,11,1],moe:['Möhren','',90,0,38,7,1],brok:['Brokkoli','g',1,0,34,3,3.5],spin:['Blattspinat, tiefgekühlt','g',1,3,23,1,3],toma:['Kirschtomaten','g',1,0,20,3,1],kart:['Kartoffeln','g',1,0,76,15.5,2],gurk:['Salatgurken','',400,0,12,2,.6],zitr:['Zitronen','',60,0,40,5,1],hefe:['Hefeflocken','EL',5,2,350,20,48],oel:['Rapsöl','EL',10,2,880,0,0],oliv:['Olivenöl','EL',10,2,880,0,0],pasta:['Nudeln aus Hartweizen, ohne Ei','g',1,2,355,71,12],reis:['Reis','g',1,2,350,77,7],milchr:['Milchreis, trocken','g',1,2,350,78,7],rl:['Rote Linsen','g',1,2,340,50,25],kich:['Kichererbsen, abgetropft','g',1,2,130,17,7.5],kidn:['Kidneybohnen, abgetropft','g',1,2,110,14,8],mais:['Mais, abgetropft','g',1,2,90,16,3],tom:['Tomaten, gehackt','g',1,2,24,4,1.2],mark:['Tomatenmark','EL',15,2,90,15,5],koko:['Kokosmilch','ml',1,2,190,3,2],sgra:['Sojagranulat, fein','g',1,2,340,15,50],soja:['Sojasauce','EL',15,2,70,7,8],edam:['Edamame, geschält, tiefgekühlt','g',1,3,125,6,11.5],gno:['Gnocchi ohne Ei','g',1,1,160,34,4],wrap:['Weizenwraps','',62,2,300,50,8],hum:['Hummus','g',1,1,250,12,7.5],datt:['Datteln, entsteint','g',1,2,290,65,2],saft:['Apfelsaft','ml',1,2,46,10.5,0],zuck:['Zucker','g',1,2,400,100,0],salz:['Salz','g',1,2,0,0,0],bruh:['Gemüsebrühe, Pulver','TL',5,2,200,25,10]};
const EZ={ban:'Banane',zwie:'Zwiebel',knob:'Knoblauchzehe',moe:'Möhre',gurk:'Salatgurke',zitr:'Zitrone',wrap:'Weizenwrap'};
const REG=['Obst und Gemüse','Kühlregal','Vorrat','Tiefkühl'];
// t: f Frühstück, v vor langen Einheiten, h nach harten Einheiten, s schnell, u unterwegs. q: Mengen für `p` Portionen
const RZ=[
['oats','Overnight Oats mit Beeren',10,'f',2,{hafer:140,drink:300,jog:200,beer:200,lein:2,ahorn:1},'Zimt',['Haferflocken, Leinsamen, Sojadrink und Joghurt verrühren.','Beeren und Ahornsirup daraufgeben und über Nacht kalt stellen.','Morgens umrühren. Hält zwei Tage im Kühlschrank.']],
['porr','Porridge mit Banane und Erdnuss',10,'fv',2,{hafer:140,drink:500,ban:2,mus:2,ahorn:1},'1 Prise Salz, Zimt',['Haferflocken mit Sojadrink und Salz aufkochen und 3 min bei kleiner Hitze rühren.','Eine Hälfte der Banane zerdrücken und unterrühren, den Rest in Scheiben darauflegen.','Erdnussmus und Ahornsirup darübergeben. Vor einer langen Einheit 2 bis 3 h vorher essen.']],
['ruehr','Rührtofu auf Brot',15,'fsh',2,{tofu:300,brot:4,papr:1,zwie:1,hefe:2,oel:1},'½ TL Kurkuma, Salz, Pfeffer',['Zwiebel und Paprika würfeln und 5 min im Öl anbraten.','Tofu mit den Fingern zerbröseln, mit Kurkuma dazugeben und 6 min braten.','Hefeflocken unterrühren, würzen und auf dem Brot servieren.']],
['bolo','Linsenbolognese',30,'h',2,{pasta:220,rl:120,tom:400,mark:2,moe:1,zwie:1,knob:2,oliv:1},'Oregano, Salz, Pfeffer',['Zwiebel, Knoblauch und Möhre fein würfeln und 5 min im Öl anbraten. Tomatenmark kurz mitrösten.','Linsen, Tomaten und 300 ml Wasser dazugeben und 15 min leise kochen, bis die Linsen weich sind.','Nudeln kochen, Sauce würzen und beides mischen.']],
['curry','Kichererbsen-Spinat-Curry mit Reis',30,'h',2,{reis:160,kich:240,spin:300,koko:200,tom:400,zwie:1,knob:2,ingw:15,oel:1},'2 EL Currypulver, Salz',['Reis kochen.','Zwiebel, Knoblauch und Ingwer hacken und 4 min im Öl anbraten. Currypulver kurz mitrösten.','Tomaten, Kokosmilch und Kichererbsen dazugeben und 10 min kochen. Spinat dazugeben und heiß werden lassen.']],
['erdn','Tofu-Brokkoli-Pfanne mit Erdnusssauce',25,'h',2,{reis:160,tofu:300,brok:350,mus:3,soja:3,zitr:1,knob:1,oel:1},'Chiliflocken',['Reis kochen. Tofu trocken tupfen, würfeln und 8 min im Öl knusprig braten.','Brokkoli in kleinen Röschen mit 50 ml Wasser dazugeben und 5 min zugedeckt garen.','Erdnussmus, Sojasauce, Zitronensaft, geriebenen Knoblauch und 80 ml heißes Wasser verrühren und darübergeben.']],
['gno','Knusprige Gnocchi mit Räuchertofu',15,'sv',2,{gno:600,rtofu:150,toma:300,mark:1,knob:2,oliv:1},'Basilikum, Salz, Pfeffer',['Räuchertofu würfeln und mit den ungekochten Gnocchi 7 min im Öl goldbraun braten.','Knoblauch hacken, mit halbierten Tomaten und Tomatenmark dazugeben und 4 min schmoren.','Würzen und mit Basilikum bestreuen.']],
['chili','Chili mit Sojagranulat',35,'h',2,{reis:140,sgra:80,kidn:250,mais:140,tom:400,mark:2,papr:1,zwie:1,oel:1,bruh:1},'2 TL Paprikapulver, 1 TL Kreuzkümmel, Chili, Salz',['Granulat mit 250 ml heißem Wasser und der Brühe 5 min quellen lassen. Reis kochen.','Zwiebel und Paprika würfeln, im Öl anbraten, Granulat und Tomatenmark dazugeben und kräftig rösten.','Tomaten, Bohnen, Mais und Gewürze dazugeben und 15 min kochen.']],
['ofen','Ofenkartoffeln mit Räuchertofu und Joghurtdip',45,'h',2,{kart:900,rtofu:200,brok:250,jog:250,zitr:.5,knob:1,oliv:2},'Paprikapulver, Salz, Pfeffer',['Ofen auf 200 °C Umluft heizen. Kartoffeln in Spalten schneiden, mit Öl und Gewürzen mischen und 20 min backen.','Räuchertofu würfeln, mit dem Brokkoli dazugeben und weitere 15 min backen.','Joghurt mit Zitronensaft, geriebenem Knoblauch und Salz verrühren.']],
['pasta','Nudeln mit einfacher Tomatensauce',20,'vs',2,{pasta:280,tom:400,mark:2,zwie:1,hefe:2,oliv:1},'Oregano, 1 Prise Zucker, Salz',['Zwiebel fein würfeln und 5 min im Öl weich dünsten. Tomatenmark kurz mitrösten.','Tomaten dazugeben und 10 min kochen. Nudeln kochen.','Alles mischen und mit Hefeflocken bestreuen. Wenig Ballaststoffe, deshalb gut am Abend vor einer langen Einheit.']],
['bowl','Reisbowl mit Edamame',20,'sv',2,{reis:200,edam:200,moe:2,gurk:.5,soja:3,mus:1,zitr:.5},'Sesam, Chiliflocken',['Reis kochen, Edamame in den letzten 4 min mitgaren.','Möhren raspeln und Gurke in Scheiben schneiden.','Sojasauce, Erdnussmus, Zitronensaft und 2 EL warmes Wasser verrühren und über alles geben.']],
['wrap','Wraps mit Kichererbsen und Hummus',15,'s',2,{wrap:4,kich:240,hum:100,papr:1,gurk:.5,oel:1},'Paprikapulver, Kreuzkümmel, Salz',['Kichererbsen trocken tupfen und mit den Gewürzen 6 min im Öl rösten.','Paprika und Gurke in Streifen schneiden, Wraps kurz erwärmen.','Mit Hummus bestreichen, füllen und einrollen. Kalt auch für die Reise geeignet.']],
['suppe','Rote-Linsen-Suppe mit Brot',25,'s',2,{rl:160,moe:2,zwie:1,ingw:15,mark:1,koko:100,bruh:2,zitr:.5,brot:4,oel:1},'1 TL Kreuzkümmel, Salz',['Zwiebel, Möhren und Ingwer würfeln und 5 min im Öl anbraten.','Linsen, Tomatenmark, Brühe, Kreuzkümmel und 800 ml Wasser dazugeben und 15 min kochen.','Kokosmilch und Zitronensaft dazugeben, pürieren und mit Brot essen.']],
['riegel','Reisriegel fürs Rad',30,'u',8,{milchr:200,datt:120,ahorn:2,mus:1,salz:2},'Backpapier',['Milchreis mit 500 ml Wasser und dem Salz 25 min leise kochen, bis er klebt und das Wasser weg ist.','Datteln fein hacken und mit Ahornsirup und Erdnussmus unterrühren.','In eine mit Backpapier ausgelegte Form drücken, über Nacht kalt stellen und in 8 Stücke schneiden. Einzeln einwickeln, gekühlt höchstens 2 Tage aufheben.']],
['ball','Dattel-Hafer-Bällchen',15,'u',12,{datt:200,hafer:120,mus:2,salz:1},'2 EL Kakao',['Datteln 10 min in heißem Wasser einweichen und abgießen.','Alles im Mixer zu einem klebrigen Teig verarbeiten.','12 Bällchen rollen und kalt stellen. Hält eine Woche.']],
['iso','Sportgetränk für eine 750-ml-Flasche',2,'u',1,{saft:300,zuck:15,salz:1},'',['Alles in die Flasche geben und mit 450 ml Wasser auffüllen.','Schütteln, bis Zucker und Salz gelöst sind. Eine Alternative, wenn du Gels nicht magst. Vorher im Training testen.']]
].map(([id,n,min,t,p,q,g,st])=>({id,n,min,t,p,q,g,st}));
const TG=[['','Alle'],['f','Frühstück'],['s','Schnell'],['v','Vor langen Einheiten'],['h','Nach harten Einheiten'],['u','Für unterwegs']];
let food={},ft='',por={},opn='';
const val=(r,i)=>Object.entries(r.q).reduce((v,[k,m])=>v+m*Z[k][2]*Z[k][i]/100,0)/r.p;
const amt=(k,m)=>{const u=Z[k][1],w=u==='g'||u==='ml'?m<20?Math.ceil(m):Math.ceil(m/5)*5:Math.ceil(m*2-1e-6)/2;return(nf(w)+' '+(u==='Scheiben'&&w===1?'Scheibe':u)).trim()+' '+(w<=1&&EZ[k]||Z[k][0])};
// Abendessen: vor langen Einheiten kohlenhydratreich, nach harten eiweißreich, sonst schnell. In fünf Tagen nichts doppelt
const dinners=(r,ps)=>{const q=ps.flatMap(p=>r[p]).filter(s=>!s.off&&!s.opt),out={},last=[],c={};for(let i=0;i<A.length*7;i++){const d=add(START,i),o=x=>q.some(s=>s.date===x&&(s.min>=75||runKm(s)>=8)),t=o(add(d,1))?'v':o(d)||q.some(s=>s.date===d&&(s.hard||s.k==='kraft'))?'h':'s',P=RZ.filter(x=>x.t.includes(t)&&x.t[0]!=='f');let k=c[t]||0,n=0;while(last.includes(P[k%P.length].id)&&n++<P.length)k++;const x=P[k%P.length];c[t]=k+1;last.push(x.id);if(last.length>4)last.shift();
 if(!ps.every(p=>Object.values(bl).some(b=>(b.who===p||b.who==='beide')&&(b.type==='reise'||b.type==='urlaub')&&b.from<=d&&d<=b.to)))out[d]=[x,{v:'viele Kohlenhydrate für morgen',h:'viel Eiweiß nach dem Training',s:'schnell gemacht'}[t]]}return out};
const need=()=>{const o={};for(const r of RZ){const f=food['r-'+r.id];if(f)for(const[k,m]of Object.entries(r.q))o[k]=(o[k]||0)+m*f.n/r.p}return o};
function meals(){const dis=ready?'':' disabled',nd=need(),ks=Object.keys(nd),L=RZ.filter(r=>r.t.includes(ft));
 $('ein').innerHTML=ks.length?`<div class="bar"><h2>Einkaufsliste</h2><button data-leer${dis}>Liste leeren</button></div><p class="mut">Für ${RZ.filter(r=>food['r-'+r.id]).map(r=>esc(r.n)).join(', ')}. Gewürze stehen im Rezept.</p>`+REG.map((g,i)=>{const q=ks.filter(k=>Z[k][3]===i);return q.length?`<h3>${g}</h3>${q.map(k=>`<label class="ck"><input type="checkbox" data-g="${k}"${food['g-'+k]?.m>=nd[k]-1e-6?' checked':''}${dis}><span>${amt(k,nd[k])}</span></label>`).join('')}`:''}).join(''):'';
 $('tg').innerHTML=TG.map(([k,n])=>`<button data-f="${k}" aria-pressed="${ft===k}">${n}</button>`).join('');
 $('rz').innerHTML=L.map(r=>{const on=food['r-'+r.id],p=por[r.id]||on?.n||r.p,w=r.p>2?'Stück':r.id==='iso'?'Flasche':'Portion';
  return`<details class="rz" id="r-${r.id}"${opn===r.id?' open':''}><summary><h3>${r.n}${on?' ✓':''}</h3><span class="mut">${r.min} min · je ${w} etwa ${Math.round(val(r,4)/10)*10} kcal, ${Math.round(val(r,5))} g Kohlenhydrate, ${Math.round(val(r,6))} g Eiweiß</span></summary><div class="bar" style="margin-block:12px"><div class="seg"><button data-p="-1" data-r="${r.id}" aria-label="Weniger"${p<=(r.p>2?r.p/2:1)?' disabled':''}>−</button><span class="cnt">${p} ${w==='Portion'&&p>1?'Portionen':w==='Flasche'&&p>1?'Flaschen':w}</span><button data-p="1" data-r="${r.id}" aria-label="Mehr"${p>=(r.p>2?r.p*2:8)?' disabled':''}>+</button></div><button data-l="${r.id}"${on?'':' class="pri"'}${dis}>${on?'Von der Liste nehmen':'Auf die Einkaufsliste'}</button></div><ul>${Object.entries(r.q).map(([k,m])=>`<li>${amt(k,m*p/r.p)}</li>`).join('')}${r.g?`<li>${r.g}</li>`:''}</ul><ol>${r.st.map(x=>`<li>${x}</li>`).join('')}</ol></details>`}).join('')}
const own=()=>Object.entries(bl).filter(([,b])=>b.type==='rennen').sort((p,q)=>p[1].from<q[1].from?-1:1);
let rid='',rwho='beide';
const rform=()=>({type:'rennen',who:rwho,name:$('w-n').value.trim(),from:$('w-d').value,to:$('w-d').value,time:$('w-t').value,k:$('w-k').value,km:+$('w-km').value.replace(',','.'),goal:$('w-g').value.trim(),prio:$('w-p').value});
function rprev(){$('w-ws').innerHTML=[...ord,'beide'].map(v=>`<button type="button" data-v="${v}" aria-pressed="${v===rwho}">${esc(N()[v])}</button>`).join('');$('w-save').disabled=!ready;$('w-save').textContent=rid?'Änderung speichern':'Wettkampf eintragen';$('w-x').hidden=!rid;
 const z=rform();if(!z.from||!(z.km>0)){$('w-pt').textContent='Mit Datum und Distanz siehst du hier, was sich im Plan ändert.';return}
 const o={...bl};delete o[rid];const K=s=>[s.date,s.off,...tell(s)].join(),A0=both(o),A1=both({...o,[rid||'neu']:z}),c='ab'.split('').reduce((v,p)=>v+A1[p].filter(s=>!s.race&&K(s)!==K(A0[p].find(y=>y.id===s.id))).length,0);
 $('w-pt').textContent=z.from<now()?'Das Datum liegt in der Vergangenheit.':(c?`Das ändert ${c} ${c===1?'Einheit':'Einheiten'} rund um den Wettkampf.`:z.from>CFG.last?'Für diesen Zeitraum sind noch keine Einheiten geplant. Sobald sie dazukommen, richten sie sich nach dem Wettkampf.':'Das ändert keine Einheit.')}
function rlist(){const n=N(),t=now(),L=[...CFG.races.map(z=>[null,{from:z.d,name:z.n||z.l,who:z.who,km:z.km,k:z.k,goal:z.z}]),...own()].sort((p,q)=>p[1].from<q[1].from?-1:1);
 $('rl').innerHTML=L.map(([id,z])=>{const d=diff(t,z.from);return`<div class="row"><div><strong>${esc(z.name)}</strong><br>${wd(z.from)} ${dm(z.from)}${z.from.slice(0,4)}${z.time?', '+esc(z.time)+' Uhr':''}${z.km?' · '+nf(z.km)+' km '+(z.k==='rad'?'Rad':'Laufen'):''}${z.who?' · '+esc(n[z.who]):''}${z.goal?'<br>Ziel: '+esc(z.goal):''}<br><span class="mut">${d>0?`In ${d} ${d===1?'Tag':'Tagen'}`:d?'Vorbei':'Heute'}${id&&z.prio!=='wichtig'?', zum Training':''}</span></div>${id?`<div class="act" style="margin:0"><button data-ed="${esc(id)}">Ändern</button><button data-rd="${esc(id)}"${ready?'':' disabled'}>Entfernen</button></div>`:'<span class="mut">Fest im Saisonplan</span>'}</div>`}).join('');rprev()}
// Symbole, 24 × 24, als Linien
const IC={lauf:'<circle cx="15" cy="4.5" r="1.8"/><path d="M6 10l4-2.5 3.5 1L11 14l3.5 2.5V21M11 14l-2 3.5H5M13.5 8.5l2 3H19"/>',rad:'<circle cx="5.5" cy="16.5" r="3.8"/><circle cx="18.5" cy="16.5" r="3.8"/><path d="M5.5 16.5L9 9.5h6.5l3 7M9 9.5l3 7 3.5-7M7.5 7H10M15.5 9.5L14.8 6.5H17.5"/>',rudern:'<path d="M3 19c1.5-1.3 3-1.3 4.5 0s3 1.3 4.5 0 3-1.3 4.5 0 3 1.3 4.5 0M5 15h14l-2 1M4 4l11 11"/><circle cx="13" cy="6.5" r="1.8"/><path d="M8.5 15l3.5-5 3 2.5"/>',kraft:'<path d="M8 12h8M6 7v10M18 7v10M3.5 9.5v5M20.5 9.5v5"/>',race:'<path d="M6 21V4M6 4.5h12l-2.5 4L18 12.5H6"/>',ess:'<path d="M7 3v18M4.5 3v4.5a2.5 2.5 0 005 0V3M17 21V3c-2.5 2-3.5 5-3.5 9.5H17"/>',play:'<path d="M8 5.5v13l10.5-6.5z"/>',ok:'<path d="M5 12.5l4.5 4.5L19 7.5"/>',r:'<path d="M9 5l7 7-7 7"/>',l:'<path d="M15 5l-7 7 7 7"/>',
woche:'<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 2.8V6.5M16 2.8V6.5"/>',fort:'<path d="M4 20.5h16M6.5 17v-4.5M12 17V5M17.5 17V9"/>',saison:'<path d="M6 21V4M6 4.5h12l-2.5 4L18 12.5H6"/>',gear:'<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>'};IC.rezepte=IC.ess;
const ic=(k,c='')=>`<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true">${IC[k]}</svg>`;
const TT={fort:'Fortschritt',rezepte:'Vegane Rezepte',saison:'Termine',reisen:'Termine',werte:'Werte und Konto'};let cur='woche',opnS={};
const nextRace=t=>[...CFG.races.filter(z=>z.t),...own().map(([,z])=>({d:z.from,t:'bis zum Wettkampf '+z.name}))].sort((x,y)=>x.d<y.d?-1:1).find(z=>t<=z.d);
function render(){const n=N(),t=now(),r=both(),left=diff(t,START);
 $('sub').textContent=left>0?`Start in ${left} ${left===1?'Tag':'Tagen'}, am ${dm(START)}`:(z=>z?`Noch ${diff(t,z.d)} Tage ${z.t}`:'Saison geschafft')(nextRace(t));
 $('who').innerHTML=['beide',...ord].map(k=>`<button data-v="${k}" aria-pressed="${view===k}">${esc(n[k])}</button>`).join('');
 $('msg').textContent=flash;
 const w0=add(START,wk*7),w6=add(w0,6),L=ord.flatMap(p=>r[p]).filter(s=>(view==='beide'||s.p===view)&&s.date>=w0&&s.date<=w6);
 $('tt').textContent=TT[cur]||`${dm(w0)} – ${dm(w6)}`;
 $('ws').textContent=cur==='woche'?`Woche ${wk+1}${CFG.easy.includes(wk)?', leicht':''}: `+ord.filter(p=>view==='beide'||view===p).map(p=>{const q=L.filter(s=>s.p===p&&!s.off&&!s.opt);return`${n[p]} ${q.length} Einheiten`}).join(', '):'';
 $('strip').innerHTML=WD.map((d,i)=>{const day=add(w0,i),q=L.filter(s=>s.date===day&&!s.off&&!s.opt);return`<button data-day="${day}"${day===t?' class="now"':''} aria-label="${d} ${dm(day)}, ${q.length} ${q.length===1?'Einheit':'Einheiten'}">${d}<b>${+day.slice(8)}</b><i>${q.map(s=>`<span class="dot p${s.p}${log[s.id]?.status==='done'?' f':''}"></span>`).join('')}</i></button>`}).join('');
 $('wxn').innerHTML=wx?.at?`Vorhersage für ${esc(wx.place)} vom ${new Date(wx.at).toLocaleString('de-DE',{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'})} Uhr, Daten von ${wx.src==='Open-Meteo'?'<a href="https://open-meteo.com/">Open-Meteo</a>':'<a href="https://openweathermap.org/">OpenWeather</a>'}. Bei schlechtem Wetter wechselt die App für heute und die nächsten zwei Tage nach drinnen.`:'';$('prev').disabled=wk<1;$('next').disabled=wk>A.length-2;
 const E=dinners(r,view==='beide'?['a','b']:[view]);$('days').innerHTML=WD.map((d,i)=>{const day=add(w0,i),e=E[day],q=L.filter(s=>s.date===day);return`<div class="day" id="d-${day}"><div class="dh"><h2>${WL[i]}</h2><span>${dm(day)}</span>${day===t?'<em>Heute</em>':''}</div><div class="list">${q.length?q.map(s=>card(s,n,w0)).join(''):'<p class="mut">Ruhetag</p>'}${e?`<button class="es" data-rz="${e[0].id}"><span>${ic('ess')}</span><span>${e[0].n}<small>Abendessen, ${e[1]}</small></span>${ic('r','ch')}</button>`:''}</div></div>`}).join('');
 $('bl').innerHTML=Object.entries(bl).filter(([,b])=>b.type!=='rennen'&&b.to>=add(t,-14)).sort((p,q)=>p[1].from<q[1].from?-1:1).map(([id,b])=>`<div class="row"><div><strong>${esc(TY[b.type]||'')}, ${esc(n[b.who]||'')}</strong><br>${dm(b.from)} bis ${dm(b.to)}${b.type==='reise'?', '+esc(EQ[b.eq]||''):''}</div><button data-del="${esc(id)}">Entfernen</button></div>`).join('')||'<p class="mut">Noch nichts eingetragen.</p>';
 $('phs').innerHTML=PH.map(p=>`<div class="ph${p[0]<=t&&t<=p[1]?' cur':''}"><h3>${p[2]}<small>${dm(p[0])} bis ${dm(p[1])}</small></h3>${ord.map(o=>`<p><strong>${esc(n[o])}</strong><br>${p[o==='a'?3:4]}</p>`).join('')}</div>`).join('');
 [...$('b-who').options].length||($('b-who').innerHTML='<option value="a"></option><option value="b"></option><option value="beide">Beide</option>');
 for(const o of $('b-who').options)o.textContent=n[o.value];$('ftpl').firstChild.textContent=`FTP von ${n.a} in Watt`;
 $('b-save').disabled=$('sf').querySelector('button').disabled=!ready;preview();meals();rlist();progress(r)}
const WL=['Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag','Sonntag'];
// Videos je Person aus config/plan: kraft (im Wechsel je Woche), gym, zimmer, lauf (Dehnen nach langen oder harten Läufen)
const vids=s=>{const V=CFG.videos?.[s.p];if(!V||s.off)return[];if(s.k==='lauf')return s.race||s.hard||s.test||runKm(s)>=6?V.lauf||[]:[];if(s.k!=='kraft')return[];const L=V[s.v||'kraft']||[],i=s.v?0:weekOf(s.date)%(L.length||1);return[...L.slice(i),...L.slice(0,i)]};
const vlink=v=>`<a class="vid" href="https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}${v.ab?'&t='+ +v.ab+'s':''}" target="_blank" rel="noopener"><span class="ic">${ic('play')}</span><span><strong>${esc(v.t)}</strong><small>${esc(v.d)}</small></span></a>`;
function card(s,n,w0){const[t,d]=tell(s).map(esc),l=log[s.id],o=ov[s.id],dis=ready?'':' disabled',fut=s.date>now(),done=l?.status==='done',b=(a,x,p='')=>`<button data-a="${a}" data-id="${s.id}"${p}${dis}>${x}</button>`;
 let act='';if(done)act=['leicht','passend','hart'].map(f=>b('f-'+f,f[0].toUpperCase()+f.slice(1),` aria-pressed="${l.feel===f}"`)).join('')+b('clear','Zurücknehmen');
 else if(s.off)act=l?.status==='missed'?b('clear','Zurücknehmen'):b('keep','Trotzdem machen');
 else act=(fut?'':b('done','Erledigt',' class="pri"')+(s.opt?'':b('missed','Nicht geschafft')))+(s.race?'':s.retry?b('clear','Nachholen streichen'):`<select data-mv="${s.id}" aria-label="Verschieben"${dis}><option value="">Verschieben auf …</option>${WD.map((x,i)=>add(w0,i)).filter(x=>x!==s.date).map(x=>`<option value="${x}">${wd(x)} ${dm(x)}</option>`).join('')}</select>`)+(s.why&&!s.retry&&!s.keep&&!o?.date?b('keep','Original behalten'):'')+(o?b('undo','Automatik wieder an'):'');
 const open=opnS[s.id]??(s.date===now()&&!s.off);
 return`<details class="s p${s.p}${done?' done':''}${s.off?' off':''}" data-s="${s.id}"${open?' open':''}><summary><span class="ic">${ic(done?'ok':s.race?'race':s.k)}</span><span><span class="who">${esc(n[s.p])}${s.off?'':done?' · erledigt':` · ${clk(s)} Uhr`}${s.opt?' · freiwillig':''}${s.why&&!s.off&&!done?' · <span class="tag">angepasst</span>':''}</span><h3>${t}</h3></span>${ic('r','ch')}</summary><div class="bd"><p>${d}</p>${s.f&&!s.off?`<p class="mut">Wetter ${s.f.when}: ${Math.round(s.f.t)} °C, ${s.f.rain<.1?'trocken':nf(Math.round(s.f.rain*10)/10)+' mm Regen'}, Böen bis ${Math.round(s.f.gust)} km/h</p>`:''}${s.why?`<p class="why">${esc(s.why)}</p>`:''}${vids(s).map(vlink).join('')}${done?'<p class="mut">Wie war’s?</p>':''}<div class="act">${act}</div></div></details>`}
// Fortschritt. Echte Werte (weather/ist-a, je Woche ab Montag: run km, min) kommen vom täglichen Abgleich, sonst zählen abgehakte Einheiten mit ihren Planwerten
let ist={},ms='km';
const mins=s=>s.k==='lauf'?runKm(s)*(s.p==='a'?6.5:7.5):s.race?s.km*2.5:s.min||0,hm=m=>m<60?Math.round(m)+' min':nf(Math.round(m/6)/10)+' h',isd=s=>log[s.id]?.status==='done';
function progress(r){const n=N(),t=now(),wn=weekOf(t),began=t>=START,V=s=>ms==='km'?s.k==='lauf'?runKm(s):0:mins(s)/60;
 const inW=(p,i)=>r[p].filter(s=>weekOf(s.date)===i&&s.date<=CFG.end),plan=q=>q.filter(s=>!s.opt&&(!s.off||log[s.id]?.status==='missed'));
 const real=(p,i,k)=>ist[p]?.weeks?.[add(START,i*7)]?.[k]||0,did=(p,i)=>Math.max(inW(p,i).filter(isd).reduce((v,s)=>v+V(s),0),real(p,i,ms==='km'?'run':'min')/(ms==='km'?1:60));
 const z=nextRace(t),x=d=>Math.max(0,Math.min(100,diff(START,d)/diff(START,END)*100)),ph=PH.find(p=>p[0]<=t&&t<=p[1])||PH[0];
 const week=`<div class="card"><h2>${began?'Diese Woche':'Woche 1'}</h2>${began?'':`<p class="mut">Hier füllt es sich, sobald ihr ab ${dm(START)} die ersten Einheiten abhakt.</p>`}${ord.map(p=>{const q=plan(inW(p,wn)),d=q.filter(isd),km=q.filter(s=>s.k==='lauf').reduce((v,s)=>v+runKm(s),0),dk=Math.max(d.filter(s=>s.k==='lauf').reduce((v,s)=>v+runKm(s),0),real(p,wn,'run'));return`<div class="me p${p}"><div><strong>${esc(n[p])}</strong><span>${d.length} von ${q.length} Einheiten</span></div><i><u style="width:${q.length?d.length/q.length*100:0}%"></u></i><p class="mut">${nf(Math.round(dk*10)/10)} von ${nf(Math.round(km*10)/10)} km gelaufen</p></div>`}).join('')}</div>`;
 const season=z?`<div class="card"><p class="big">${diff(t,z.d)} <small>Tage</small></p><p>${esc(z.t)}</p><div class="sea" role="img" aria-label="${Math.round(x(t))} Prozent der Saison sind vorbei"><u style="width:${x(t)}%"></u>${CFG.races.map(q=>`<i style="left:${Math.min(97,x(q.d))}%"></i>`).join('')}${own().map(([,q])=>`<i class="own" style="left:${x(q.from)}%"></i>`).join('')}</div><p class="mut">${began?'Aktuelle Phase':'Erste Phase'}: ${esc(ph[2])}, bis ${dm(ph[1])}</p></div>`:'';
 const f=Math.max(0,Math.min(A.length-6,wn-4)),I=[0,1,2,3,4,5].map(i=>i+f).filter(i=>i<A.length),mx=Math.max(1,...ord.flatMap(p=>I.map(i=>Math.max(did(p,i),plan(inW(p,i)).reduce((v,s)=>v+V(s),0))))),fm=v=>nf(ms==='km'?Math.round(v):Math.round(v*10)/10);
 const weeks=`<div class="card"><div class="bar"><h2>Wochen</h2><div class="seg" id="ms"><button data-m="km" aria-pressed="${ms==='km'}">km laufen</button><button data-m="h" aria-pressed="${ms==='h'}">Stunden</button></div></div>${ord.map(p=>`<div class="p${p}" style="margin-top:18px"><h3>${esc(n[p])}</h3><div class="cols">${I.map(i=>{const pl=plan(inW(p,i)).reduce((v,s)=>v+V(s),0),d=did(p,i);return`<div${i===wn&&began?' class="cw"':''} aria-label="Woche ${i+1}: ${fm(d)} von ${fm(pl)} ${ms==='km'?'km':'Stunden'}"><b>${d?fm(d)+'/':''}${fm(pl)}</b><div class="p"><i style="height:${pl/mx*100}%"></i><u style="height:${d/mx*100}%"></u></div>${dm(add(START,i*7))}</div>`}).join('')}</div><p class="lg"><span>geschafft</span><span class="pl">geplant</span></p></div>`).join('')}</div>`;
 const D0=ord.map(p=>{const q=r[p].filter(isd),W=ist[p]?.weeks||{},R=k=>Object.entries(W).filter(([d])=>d>=START).reduce((v,[,w])=>v+(w[k]||0),0),mxr=k=>Math.max(0,...Object.entries(W).filter(([d])=>d>=START).map(([,w])=>w[k]||0)),sum=g=>q.reduce((v,s)=>v+g(s),0);return{p,c:q.length,km:Math.max(sum(s=>s.k==='lauf'?runKm(s):0),R('run')),m:Math.max(sum(mins),R('min')),lr:Math.max(0,...q.filter(s=>s.k==='lauf').map(runKm),mxr('lrun')),lb:Math.max(0,...q.filter(s=>s.k==='rad').map(mins),mxr('lbike')),feel:['leicht','passend','hart'].map(k=>[k,q.filter(s=>log[s.id].feel===k).length])}});
 const km1=v=>nf(Math.round(v*10)/10)+' km',tot=D0.some(d=>d.c||d.km||d.m)?`<div class="card"><h2>Seit dem Start</h2><table><tr><td></td>${D0.map(d=>`<th>${esc(n[d.p])}</th>`).join('')}</tr>${[['Einheiten',d=>d.c],['Gelaufen',d=>km1(d.km)],['Trainingszeit',d=>hm(d.m)],['Längster Lauf',d=>d.lr?km1(d.lr):'–'],['Längste Radeinheit',d=>d.lb?hm(d.lb):'–'],['Fühlte sich an',d=>d.feel.filter(y=>y[1]).map(y=>`${y[1]}× ${y[0]}`).join('<br>')||'–']].map(([l,g])=>`<tr><td>${l}</td>${D0.map(d=>`<td>${g(d)}</td>`).join('')}</tr>`).join('')}</table></div>`:'';
 const ez=ord.map(p=>{const q=(ist[p]?.easy||[]).slice(-12);if(q.length<3)return'';const v=q.map(e=>e[1]),lo=Math.min(...v)-10,hi=Math.max(...v)+10,X=i=>10+i*300/(q.length-1),Y=s=>20+(s-lo)/(hi-lo)*90,c=v.at(-1)-v[0];
  return`<div class="card p${p}" id="ez"><h2>${esc(n[p])}: Tempo bei lockerem Puls</h2><p class="mut">Läufe bis Puls ${CFG.hr[p]+3}. Steigt die Linie, wirst du bei gleicher Anstrengung schneller.</p><svg viewBox="0 0 320 140" role="img" aria-label="Von ${mm(v[0])} auf ${mm(v.at(-1))} Minuten je Kilometer"><polyline points="${q.map((e,i)=>X(i)+','+Y(e[1])).join(' ')}" fill="none" stroke="var(--c)" stroke-width="2"/>${q.map((e,i)=>`<circle cx="${X(i)}" cy="${Y(e[1])}" r="4.5" fill="var(--c)" stroke="var(--card)" stroke-width="2"><title>${dm(e[0])} ${mm(e[1])}/km, Puls ${+e[2]}</title></circle>`).join('')}<text x="4" y="${Y(v[0])-10}">${mm(v[0])}/km</text><text x="316" y="${Y(v.at(-1))-10}" text-anchor="end">${mm(v.at(-1))}/km</text><text x="4" y="136">${dm(q[0][0])}</text><text x="316" y="136" text-anchor="end">${dm(q.at(-1)[0])}</text></svg><p>${Math.abs(c)<4?'Bisher unverändert.':`${Math.abs(c)} s je km ${c<0?'schneller':'langsamer'} als beim ersten Lauf.`}</p></div>`}).join('');
 $('s-fort').innerHTML=week+weeks+season+tot+ez+(ist.a?.at?`<p class="mut nt">Echte Trainings von ${esc(n.a)}, Stand ${new Date(ist.a.at).toLocaleString('de-DE',{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'})} Uhr. Sonst zählen abgehakte Einheiten mit ihren Planwerten.</p>`:'<p class="mut nt">Abgehakte Einheiten zählen mit ihren Planwerten.</p>')}
const form=()=>({who:$('b-who').value,type:$('b-type').value,eq:$('b-eq').value,from:$('b-from').value,to:$('b-to').value});
function preview(){const b=form();$('b-ws').innerHTML=[...ord,'beide'].map(v=>[...$('b-who').options].find(o=>o.value===v)).map(o=>`<button type="button" data-v="${o.value}" aria-pressed="${o.value===b.who}">${esc(o.text)}</button>`).join('');
 for(const x of $('b-ds').children)x.setAttribute('aria-pressed',!!b.from&&b.to===add(b.from,x.dataset.n-1));
 $('b-eql').hidden=b.type!=='reise';if(!b.from||!b.to)return;if(b.to<b.from){$('prev-t').textContent='Das Ende liegt vor dem Anfang.';return}
 const k=s=>[s.date,s.off,...tell(s)].join(),o=both(),x=both({...bl,neu:b});let c=0;for(const p of'ab')x[p].forEach((s,i)=>{if((b.who===p||b.who==='beide')&&k(s)!==k(o[p][i]))c++});
 $('prev-t').textContent=(c?`Das ändert ${c} ${c===1?'Einheit':'Einheiten'}.`:b.from>CFG.last?'Für diesen Zeitraum sind noch keine Einheiten geplant. Der Eintrag gilt, sobald sie dazukommen.':'Das ändert keine Einheit.')+(b.type==='urlaub'&&diff(b.from,b.to)>=7?' Danach folgt eine Woche mit 70 % Umfang.':'')+(b.type==='schmerz'?' Halten die Schmerzen länger als eine Woche an, bitte ärztlich abklären lassen.':'')}
let q=Promise.resolve();
const save=(path,data)=>q=q.then(()=>data?db.doc(path).set(data):db.doc(path).delete()).then(()=>{flash=''},()=>{flash='Das wurde nicht gespeichert. Prüfe die Verbindung und versuch es noch einmal.'}).then(render);
function tab(){const h=location.hash.slice(1),t=['woche','fort','rezepte','reisen','saison','werte'].includes(h)?h:'woche',mv=cur!==t,on=(b,v)=>v?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current');cur=t;for(const k of['woche','fort','rezepte','reisen','saison','werte'])$('s-'+k).hidden=k!==t;for(const b of $('tabs').children)on(b,b.dataset.t===(t==='reisen'?'saison':t));
 for(const b of $('trm').children)b.setAttribute('aria-pressed',b.dataset.g===t);$('trm').hidden=t!=='saison'&&t!=='reisen';$('strip').hidden=$('wkn').hidden=t!=='woche';$('gear').parentNode.hidden=t==='woche'||t==='werte';if(mv){render();scrollTo(0,0)}}
for(const b of $('tabs').children)b.innerHTML=ic(b.dataset.t)+`<span>${b.textContent}</span>`;
$('prev').innerHTML=ic('l');$('next').innerHTML=ic('r');$('gear').innerHTML=ic('gear');$('gear').onclick=()=>{location.hash='werte';tab()};
$('trm').onclick=e=>{const g=e.target.dataset.g;if(g){location.hash=g;tab()}};
$('strip').onclick=e=>{const d=e.target.closest('[data-day]')?.dataset.day;if(d)$('d-'+d).scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})};
$('days').addEventListener('click',e=>{const d=e.target.closest('summary')?.parentNode;if(d)opnS[d.dataset.s]=!d.open});
$('s-fort').onclick=e=>{const m=e.target.dataset.m;if(m){ms=m;render();$('ms').querySelector(`[data-m="${m}"]`).focus()}};
addEventListener('hashchange',tab);
$('tabs').onclick=e=>{const t=e.target.closest('[data-t]')?.dataset.t;if(t){location.hash=t;tab()}};
$('who').onclick=e=>{const v=e.target.dataset.v;if(v){view=v;try{localStorage.view=v}catch{}render()}};
$('prev').onclick=()=>{wk--;render()};$('next').onclick=()=>{wk++;render()};$('cur').onclick=()=>{wk=weekOf(now());render()};
$('days').onclick=e=>{const b=e.target.closest('[data-a]');if(!b)return;const id=b.dataset.id,a=b.dataset.a,s=both()[id.split('-')[1]].find(x=>x.id===id);
 if(a==='done')save('log/'+id,{status:'done',date:s.date,wx:s.wx||'',at:Date.now()});
 if(a==='missed')save('log/'+id,{status:'missed',again:!!s.retry,at:Date.now()});
 if(a==='clear')save('log/'+id,null);if(a.startsWith('f-'))save('log/'+id,{...log[id],feel:a.slice(2)});
 if(a==='keep')save('moves/'+id,{keep:true});if(a==='undo')save('moves/'+id,null)};
$('days').onchange=e=>{const id=e.target.dataset.mv;if(id&&e.target.value)save('moves/'+id,{date:e.target.value,keep:!!ov[id]?.keep})};
$('bf').oninput=e=>{const f=$('b-from').value,t=$('b-to');if(e.target.id==='b-from'&&f&&(!t.value||t.value<f))t.value=f;preview()};
$('b-ws').onclick=e=>{const v=e.target.dataset.v;if(v){$('b-who').value=v;preview();$('b-ws').querySelector(`[data-v="${v}"]`).focus()}};
$('b-ds').onclick=e=>{const n=e.target.dataset.n;if(!n)return;if(!$('b-from').value)$('b-from').value=now();$('b-to').value=add($('b-from').value,n-1);preview()};
$('bf').onsubmit=e=>{e.preventDefault();const b=form();if(!ready||b.to<b.from)return;save('blocks/'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),b);$('b-from').value=$('b-to').value='';$('prev-t').textContent='Eingetragen. Der Wochenplan ist angepasst.'};
$('tg').onclick=e=>{const f=e.target.dataset.f;if(f!=null){ft=f;meals()}};
$('rz').addEventListener('toggle',e=>{const i=e.target.id?.slice(2);if(e.target.open){if(opn&&opn!==i&&$('r-'+opn))$('r-'+opn).open=false;opn=i}else if(opn===i)opn=''},true);
$('rz').onclick=e=>{const d=e.target.dataset;if(d.p){const r=RZ.find(x=>x.id===d.r),s=r.p>2?r.p/2:1,on=food['r-'+r.id];por[r.id]=(por[r.id]||on?.n||r.p)+s*d.p;if(on&&ready)save('food/r-'+r.id,{n:por[r.id]});meals();$('rz').querySelector(`[data-r="${d.r}"][data-p="${d.p}"]`)?.focus()}
 if(d.l&&ready){const r=RZ.find(x=>x.id===d.l);save('food/r-'+r.id,food['r-'+r.id]?null:{n:por[r.id]||r.p})}};
$('ein').onchange=e=>{const k=e.target.dataset.g;if(k&&ready)save('food/g-'+k,e.target.checked?{m:need()[k]}:null)};
$('ein').onclick=e=>{if('leer'in e.target.dataset&&ready)Object.keys(food).forEach(k=>save('food/'+k,null))};
$('days').addEventListener('click',e=>{const i=e.target.closest('[data-rz]')?.dataset.rz;if(i){ft='';opn=i;location.hash='rezepte';tab();meals();$('r-'+i).scrollIntoView({block:'start'})}});
const rreset=()=>{rid='';for(const i of['w-n','w-d','w-t','w-km','w-g'])$(i).value='';rprev()};
$('wf').oninput=rprev;$('w-ws').onclick=e=>{const v=e.target.dataset.v;if(v){rwho=v;rprev();$('w-ws').querySelector(`[data-v="${v}"]`).focus()}};
$('w-x').onclick=rreset;
$('wf').onsubmit=e=>{e.preventDefault();const z=rform();if(!ready)return;if(!z.name||!(z.km>0&&z.km<1000)){$('w-pt').textContent='Bitte Name und Distanz in Kilometern eintragen.';return}
 const f=!!rid;save('blocks/'+(rid||Date.now().toString(36)+Math.random().toString(36).slice(2,6)),z).then(()=>{if(!flash){rreset();$('w-pt').textContent=f?'Geändert.':'Eingetragen. Der Wochenplan ist angepasst.'}})};
$('rl').onclick=e=>{const{ed,rd}=e.target.dataset;if(rd&&ready){if(rid===rd)rreset();save('blocks/'+rd,null)}
 if(ed){const z=bl[ed];rid=ed;rwho=z.who;$('w-n').value=z.name;$('w-d').value=z.from;$('w-t').value=z.time||'';$('w-k').value=z.k;$('w-km').value=nf(z.km);$('w-g').value=z.goal||'';$('w-p').value=z.prio;rprev();$('w-h').scrollIntoView({block:'start'});$('w-n').focus({preventScroll:true})}};
$('bl').onclick=e=>{const id=e.target.dataset.del;if(id&&ready)save('blocks/'+id,null)};
$('sf').onsubmit=e=>{e.preventDefault();if(ready)save('settings/main',{a:$('n-a').value.trim()||st.a,b:$('n-b').value.trim()||st.b,ftp:+$('ftp').value})};
const lib=()=>window.jspdf?Promise.resolve():new Promise((r,j)=>{const s=document.createElement('script');s.src='vendor/jspdf.umd.min.js';s.onload=r;s.onerror=j;document.head.append(s)});
function makePdf(){const P=new jspdf.jsPDF({orientation:'landscape',format:'a4'}),r=both(),n=N(),w0=add(START,wk*7),c=[14,38,162],W=118;
 P.setFillColor(169,63,39);P.rect(0,0,297,22,'F');P.setTextColor(255);P.setFont('helvetica','bold');P.setFontSize(20);P.text(`Woche ${wk+1}: ${dm(w0)} bis ${dm(add(w0,6))}`,14,14.5);
 P.setTextColor(35,24,21);P.setFontSize(13);P.text(n[ord[0]],c[1],30);P.text(n[ord[1]],c[2],30);let y=34;const H=[],cell=(s)=>{const[t,d]=tell(s);P.setFontSize(9);return{t:t+(s.opt?' (freiwillig)':''),d:P.splitTextToSize(d,W-8)}};
 for(let i=0;i<7;i++){const day=add(w0,i),q=ord.map(p=>r[p].filter(s=>s.date===day&&!s.off).map(cell));H.push([day,q,Math.max(...q.map(z=>z.reduce((v,s)=>v+7+s.d.length*3.9,0)),10)+4])}
 const f=Math.min(1.25,168/H.reduce((v,h)=>v+h[2],0));
 for(const[day,qs,h]of H){P.setDrawColor(200);P.line(14,y,283,y);P.setFont('helvetica','bold');P.setFontSize(13);P.text(wd(day),14,y+6);P.setFont('helvetica','normal');P.setFontSize(9);P.text(dm(day),14,y+10.5);
  qs.forEach((z,k)=>{let v=y+6;if(!z.length){P.setFontSize(10);P.setTextColor(120);P.text('Ruhetag',c[k+1],v);P.setTextColor(35,24,21)}for(const s of z){P.rect(c[k+1],v-3.4,3.8,3.8);P.setFont('helvetica','bold');P.setFontSize(11);P.text(s.t,c[k+1]+6,v);P.setFont('helvetica','normal');P.setFontSize(9);P.text(s.d,c[k+1]+6,v+4.4);v+=7+s.d.length*3.9}});y+=h*f}
 return P.output('blob')}
$('pdf').onclick=async()=>{const b=$('pdf');b.disabled=true;try{const d=await claude?.use?.('downloads');if(!d)throw 0;await lib();await d.save({filename:`trainingswoche-${wk+1}.pdf`,data:makePdf()});flash=''}catch(e){flash=e?.code==='declined'||/declin|cancel/i.test(e?.code||e?.message||'')?'':'Das PDF ließ sich hier nicht speichern. Versuch es noch einmal.'}b.disabled=false;$('msg').textContent=flash};
const fill=()=>{$('n-a').value=st.a;$('n-b').value=st.b;$('ftp').value=st.ftp};
async function start(){try{view=localStorage.view||'beide'}catch{}if(!['beide','a','b'].includes(view))view='beide';wk=weekOf(now());flash='Eure Einträge werden geladen …';fill();tab();render();
 const slow=setTimeout(()=>{if(!ready){flash='Eure Einträge sind gerade nicht erreichbar. Du siehst den Grundplan, Eintragen geht erst mit Verbindung.';render()}},10000);
 claude?.use?.('user')?.then(u=>u?.isOwner()).then(o=>{if(o)ord=['a','b'];$('b-who').value=ord[0];render()},()=>{});
 db=await claude?.use?.('db')||null;if(!db){clearTimeout(slow);flash='Speichern geht hier nicht. Lade die Seite neu.';render();return}
 const got=new Set,sub=(c,f)=>db.collection(c).onSnapshot(s=>{const o={};s.docs.forEach(d=>o[d.id]=d.data());f(o);if(!s.metadata?.fromCache)got.add(c);if(!ready&&got.size===6){ready=true;clearTimeout(slow);flash=''}if(!document.activeElement?.matches?.('#days select'))render()},()=>{flash='Eure Einträge ließen sich nicht laden. Lade die Seite neu.';render()});
 sub('log',o=>log=o);sub('moves',o=>ov=o);sub('food',o=>food=o);sub('blocks',o=>bl=o);sub('weather',o=>{wx=o.now||null;ist={a:o['ist-a'],b:o['ist-b']}});sub('settings',o=>{if(o.main){const n={...st,...o.main};if(JSON.stringify(n)!==JSON.stringify(st)){st=n;fill()}}})}
const F=['b-who','b-type','b-eq','b-from','b-to'];
const boot=d=>{start();if(d?.f){F.forEach((i,k)=>$(i).value=d.f[k]);preview()}};
claude?.hot?.snapshot?.(()=>({f:F.map(i=>$(i).value)}));
claude?.hot?.ready?claude.hot.ready(boot):boot(claude?.hot?.data);

$('se-t').textContent=CFG.season;$('se-n').textContent=CFG.note;
}
