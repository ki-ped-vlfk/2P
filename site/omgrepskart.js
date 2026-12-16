// The illustrated concept map of 2P (omgrepskart.html). Drawn as SVG from data/omgrepskart.json
// (built from data/2P.json by scripts/bygg.py) and the layout in omgrepskart-oppsett.js.
// It reads, never writes, the mapping and trainer results stored on this device.
import { SY, W, HH, CX, CY, CR, REG, KORT, IDE, TUR } from "./omgrepskart-oppsett.js";
import { synleg } from "./trening.js";

const LAGRING = "kartleggar-2P-status"; // written by the mapper (app.js)
const OVING = "trening-2P-framgang"; // written by the trainer (tren.js)
const lesLagra = (k) => {
  try {
    return JSON.parse(localStorage.getItem(k) ?? "null");
  } catch {
    return null;
  }
};
const [DATA, MEDTR] = await Promise.all([
  fetch("data/omgrepskart.json").then((r) => r.json()),
  fetch("data/trening-nodar.json").then((r) => r.json()).catch(() => []),
]);
// Status per node, as on the start page: the mapping, lifted by practice done after it.
const ST = {};
{
  const kart = lesLagra(LAGRING)?.status ?? {}, ov = lesLagra(OVING)?.node ?? {};
  for (const id in DATA.N) {
    const f = "2P/" + id, k = kart[f]?.kjelde === "utleidd" ? { ...kart[f], verdi: "truleg" } : kart[f];
    const v = synleg(k, ov[f]);
    if (v !== "ukjend") ST[id] = v;
  }
}
const TREN = new Set(MEDTR);
const ETK = { heilt: "Kan", truleg: "Truleg", ovd: "Øvd i trenaren", delvis: "På veg", ikkje: "Ikkje enno", ukjend: "Ikkje kartlagt" };
const TK = { heilt: "✓", truleg: "✓", ovd: "✓", delvis: "~", ikkje: "", ukjend: "" };
const trenLenkje = (id) => `tren.html#node/${encodeURIComponent("2P/" + id)}`;
const kartleggLenkje = (k) => `./#kartlegg/${encodeURIComponent(k)}`;
// Back from the trainer or the mapper with the browser's back button: read the results again.
addEventListener("pageshow", (v) => { if (v.persisted) location.reload(); });

const GR=[['Tal og algebra',['prosent','likningar','ulikskapar']],['Økonomi',['indeksar','personleg-okonomi']],['Statistikk',['statistikk','datasett']],['Geometri',['geometri']],['Frå 1P',['forkunnskap']]];
const TURAR=[...TUR,['Dette må alle kunne','Heile kjerneløypa i 2P, tema for tema.',DATA.L.map(i=>[i,(DATA.N[i][3].match(/^.*?[.!?](\s|$)/)||[DATA.N[i][3]])[0]])]];
// Sketchy drawing helpers
let sd=11;const rn=()=>{sd=(sd*16807)%2147483647;return sd/2147483647-.5},j=(v,k=1.6)=>(v+rn()*k).toFixed(1);
const P=(d,c)=>`<path d="${d}" class="${c}"/>`;
const r=(x,y,w,h,c='p')=>P(`M${j(x)} ${j(y)}Q${j(x+w/2)} ${j(y,2.4)} ${j(x+w)} ${j(y)}Q${j(x+w,2)} ${j(y+h/2)} ${j(x+w)} ${j(y+h)}Q${j(x+w/2)} ${j(y+h,2.4)} ${j(x)} ${j(y+h)}Q${j(x,2)} ${j(y+h/2)} ${j(x)} ${j(y)}Z`,c);
const e=(x,y,a,b,c='p')=>`<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" class="${c}"/>`;
const l=(...q)=>{let d=`M${j(q[0])} ${j(q[1])}`;for(let i=2;i<q.length;i+=2)d+=`L${j(q[i])} ${j(q[i+1])}`;return P(d,'n')};
const ld=(...q)=>l(...q).replace('"n"','"n d"');
const hd=(x,y,v)=>{const q=a=>`${(x-9*Math.cos(v+a)).toFixed(1)} ${(y-9*Math.sin(v+a)).toFixed(1)}`;return P(`M${q(.5)}L${x} ${y}L${q(-.5)}`,'n')};
const a=(...q)=>{const n=q.length;return l(...q)+hd(q[n-2],q[n-1],Math.atan2(q[n-1]-q[n-3],q[n-2]-q[n-4]))};
const b=(x,y,u,v,X,Y,h=1)=>P(`M${x} ${y}Q${u} ${v} ${X} ${Y}`,'n')+(h?hd(X,Y,Math.atan2(Y-v,X-u)):'');
const t=(x,y,s,z=15,c='',an='middle')=>`<text x="${x}" y="${y}" font-size="${z}" text-anchor="${an}"${c?` class="${c}"`:''}>${s}</text>`;
const m=(x,y,s,z=14,an='middle',c='')=>t(x,y,s,z,'mo '+c,an);
const row=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
// axes, function curve (f maps 0..1 to 0..1 upwards), filled area
const ax=(x,y,w,h)=>l(x,y-h,x,y,x+w,y)+hd(x,y-h,-Math.PI/2)+hd(x+w,y,0);
const fn=(f,x,y,w,h,u0=0,u1=1,c='n',k=16)=>{let d='';for(let i=0;i<=k;i++){const u=u0+(u1-u0)*i/k;d+=(i?'L':'M')+(x+u*w).toFixed(1)+' '+(y-f(u)*h).toFixed(1)}return P(d,c)};
const dot=(x,y,c='s')=>e(x,y,4,4,c);
const grid=(x,y,c,rw,cw,rh,f=()=>'p')=>row(rw,i=>row(c,k=>r(x+k*cw,y+i*rh,cw,rh,f(i,k))));
const D={
// Prosent og vekst
'prosentvis-endring':()=>m(-34,-26,'100',20)+a(-8,-32,20,-32)+m(44,-26,'120',20)+r(-34,-6,68,28,'f')+t(0,14,'+20 %',17,'bd'),
'prosentpoeng':()=>l(-62,18,10,18)+r(-54,-22,26,40)+r(-18,-38,26,56,'f')+m(-41,-30,'20 %',12)+m(-5,-46,'25 %',12)+t(40,-8,'+5',22,'bd')+t(40,12,'poeng',14),
'vekstfaktor':()=>r(-52,-50,104,58,'f')+m(0,-8,'· 1,08',26)+t(0,24,'gong med',14),
'fleire-endringar':()=>e(-50,-14,14,14)+a(-34,-14,-14,-14)+m(-24,-28,'·1,1',13)+e(2,-14,14,14)+a(18,-14,38,-14)+m(28,-28,'·0,9',13)+e(54,-14,14,14,'f')+m(0,20,'1,1·0,9 = 0,99',13),
'lineaer-mot-eksponentiell':()=>ax(-56,18,112,74)+fn(u=>u*.55,-56,18,104,74)+fn(u=>(Math.pow(6,u)-1)/5,-56,18,104,74,0,1,'n')+t(52,-28,'eks.',13)+t(56,-4,'lin.',13),
'eksponentiell-modell':()=>ax(-56,18,112,74)+fn(u=>.12+.85*(Math.pow(5,u)-1)/4,-56,18,104,74)+r(-30,-62,82,26,'f')+m(11,-44,'a·bˣ',17),
'eksponentiell-regresjon':()=>ax(-56,18,112,74)+fn(u=>.08+.9*(Math.pow(5,u)-1)/4,-56,18,104,74)+[[.1,.14],[.3,.2],[.5,.38],[.7,.5],[.9,.84]].map(([u,v])=>dot(-56+u*104,18-v*74,'f')).join(''),
'finne-tid-eller-prosent':()=>ax(-56,18,112,74)+fn(u=>.1+.88*(Math.pow(5,u)-1)/4,-56,18,104,74)+ld(-56,-26,22,-26)+ld(22,-26,22,18)+dot(22,-26,'f')+m(22,34,'x = ?',13),
'lese-program':()=>r(-60,-56,120,82,'s')+m(-50,-34,'for år in',13,'start','w')+m(-36,-15,'v=v*1.05',13,'start','w')+m(-50,4,'print(v)',13,'start','w'),
// Likningar
'likning-og-losing':()=>l(-56,-30,56,-30)+P('M-6 22L0 -30L6 22Z','f')+l(-14,22,14,22)+l(-46,-30,-52,-12,-40,-12,-46,-30)+l(46,-30,40,-12,52,-12,46,-30)+r(-56,-12,20,14,'f')+r(36,-12,20,14,'f')+m(-46,-18,'x',13)+m(46,-18,'4',13),
'losingsstrategi':()=>m(0,-30,'2x + 3 = 11',16)+a(0,-20,0,-4)+r(-34,0,68,28,'f')+m(0,20,'x = 4',17),
'setje-opp-likning':()=>r(-60,-56,64,52)+row(3,i=>l(-52,-42+i*14,-6,-42+i*14))+a(10,-30,26,-18)+r(18,-16,44,30,'f')+m(40,4,'x',20),
'formelregning':()=>m(0,-34,'A = g·h',17)+a(0,-24,0,-8)+r(-38,-4,76,30,'f')+m(0,16,'h = A/g',16),
'andregradslikning':()=>l(-58,0,58,0)+fn(u=>-((u-.5)**2)*4+.45,-50,0,100,56,0,1,'n')+dot(-28,0,'f')+dot(28,0,'f')+m(0,26,'x² − 4 = 0',13),
'likningssett':()=>P('M-56 -52q-8 0 -8 8v12q0 6 -6 6q6 0 6 6v12q0 8 8 8','n')+m(-48,-30,'x + y = 10',15,'start')+m(-48,-4,'x − y = 2',15,'start')+r(-28,6,56,22,'f')+m(0,22,'(6, 4)',13),
'innsetjingsmetoden':()=>r(-62,-52,62,24,'f')+m(-31,-35,'y = 2x',13)+b(-20,-26,0,0,22,-6)+m(16,8,'x + 2x = 9',14)+m(0,30,'x = 3',14),
'grafisk-losing':()=>ax(-56,18,112,74)+fn(u=>.1+.8*u,-56,18,104,74)+fn(u=>.9-.6*u,-56,18,104,74)+dot(-56+.5714*104,18-(.1+.8*.5714)*74,'f'),
'losing-med-cas':()=>r(-62,-50,124,70)+r(-62,-50,124,18,'f')+t(-52,-36,'CAS',13,'bd','start')+m(-52,-12,'Løys(2x+3=11)',12,'start')+m(-52,10,'→ {x = 4}',13,'start'),
'likningssett-andre-grad':()=>ax(-56,18,112,74)+fn(u=>((u-.5)**2)*3.2+.05,-56,18,104,74)+fn(u=>.15+.6*u,-56,18,104,74)+dot(-56+.235*104,18-(.15+.6*.235)*74,'f')+dot(-56+.952*104,18-(.15+.6*.952)*74,'f'),
// Ulikskapar
'ulikskap':()=>l(-60,0,60,0)+row(5,i=>l(-48+i*24,-5,-48+i*24,5))+e(0,0,6,6,'p')+P('M6 -12H56','n')+hd(58,-12,0)+m(0,-26,'x > 2',16)+m(0,24,'2',13),
'losing-ulikskap':()=>m(0,-30,'3x − 2 < 7',16)+a(0,-20,0,-4)+r(-34,0,68,28,'f')+m(0,20,'x < 3',17),
'snu-teiknet':()=>m(0,-34,'−2x < 6',16)+r(-34,-14,68,28,'f')+m(0,6,'x > −3',16)+b(46,-36,72,-22,46,-6)+t(62,-46,'snu!',13,'bd'),
'grafisk-ulikskap':()=>ax(-56,18,112,74)+fn(u=>.15+.7*u,-56,18,104,74)+P('M-4 18H48','n f')+l(-4,18,-4,-21)+fn(u=>.5,-56,18,104,74,0,1,'n d')+r(-4,22,52,6,'f'),
'ulikskap-cas':()=>r(-62,-50,124,70)+r(-62,-50,124,18,'f')+t(-52,-36,'CAS',13,'bd','start')+m(-52,-12,'Løys(3x−2<7)',12,'start')+m(-52,10,'→ {x < 3}',13,'start'),
'andregradsulikskap':()=>l(-58,0,58,0)+fn(u=>((u-.5)**2)*4-.4,-50,0,100,56,0,1,'n')+P('M-22 0H22','n')+r(-22,-3,44,6,'f')+dot(-22,0,'p')+dot(22,0,'p')+m(0,26,'x² < 4',13),
// Lønn, indeksar og reallønn
'brutto-og-nettolonn':()=>r(-62,-60,124,84)+t(-54,-40,'Brutto',13,'','start')+m(54,-40,'40 000',12,'end')+t(-54,-20,'Skatt',13,'','start')+m(54,-20,'−12 000',12,'end')+l(-54,-10,54,-10)+r(-58,-4,116,22,'f')+t(-52,12,'Netto',13,'bd','start')+m(52,12,'28 000',12,'end'),
'skatt-og-trekk':()=>e(-16,-14,38,38)+P('M-16 -14L-16 -52A38 38 0 0 1 20 -26Z','f')+t(-20,4,'til deg',13)+t(42,-50,'skatt',14,'bd'),
'prisindeks':()=>l(-58,18,58,18)+row(4,i=>r(-50+i*28,18-[40,46,52,62][i],22,[40,46,52,62][i],i==3?'f':'p'))+m(-39,-28,'100',12)+m(45,-50,'118',12),
'rekne-med-indeks':()=>r(-62,-46,124,60,'f')+m(-32,-24,'pris',14)+l(-54,-16,-10,-16)+m(-32,2,'indeks',14)+m(0,-10,'=',20)+m(32,-24,'pris',14)+l(10,-16,54,-16)+m(32,2,'indeks',14),
'kpi':()=>P('M-48 -30H48L38 16H-38Z','p')+l(-30,-30,-14,-56)+l(30,-30,14,-56)+e(-20,-40,10,8,'f')+r(-2,-50,18,20,'f')+e(26,-38,8,9,'f')+m(0,-2,'KPI',18),
'kroneverdi':()=>e(-18,-14,34,34,'f')+e(-18,-14,26,26,'n')+t(-18,-6,'kr',22,'bd')+m(44,-26,'100',14)+l(28,-20,60,-20)+m(44,-4,'KPI',14),
'nominell-og-reallonn':()=>l(-58,18,58,18)+r(-50,-30,30,48)+r(-14,-50,30,68)+t(-35,-36,'før',12)+t(1,-56,'no',12)+r(24,-32,30,50,'f')+t(39,34,'real',13),
'rekne-reallonn':()=>m(0,-34,'lønn · 100',17)+l(-54,-24,54,-24)+m(0,-4,'KPI',17)+r(-52,6,104,24,'f')+t(0,23,'= reallønn',14),
// Personleg økonomi
'budsjett-og-rekneskap':()=>r(-58,-56,116,82)+l(0,-56,0,26)+t(-29,-38,'inn',14,'bd')+t(29,-38,'ut',14,'bd')+l(-58,-30,58,-30)+row(3,i=>l(-48,-16+i*12,-10,-16+i*12)+l(10,-16+i*12,48,-16+i*12))+r(-58,14,116,12,'f'),
'rekneark-formlar':()=>grid(-60,-54,4,4,30,18,(i,k)=>i==2&&k==2?'f':'p')+m(-45,-40,'A',11)+m(-15,-40,'B',11)+r(-14,26,92,22,'p')+m(32,42,'=B2*1,05',12),
'sparing-og-rente':()=>P('M-40 -34V12Q-40 24 -28 24H28Q40 24 40 12V-34','p')+l(-46,-34,46,-34)+row(3,i=>e(-18+i*18,8-((i%2)*6),10,6,'f')+e(-18+i*18,-4-((i%2)*6),10,6,'f'))+t(0,-44,'+ rente',14,'bd'),
'sparing-i-rekneark':()=>grid(-60,-56,2,5,46,16,(i,k)=>k==1?'f':'p')+row(5,i=>m(-37,-44+i*16,'År '+(i+1),11)+m(9,-44+i*16,['1000','1030','1061','1093','1126'][i],11))+a(46,-50,46,20),
'kredittkort':()=>r(-56,-48,112,70,'f')+r(-56,-34,112,12,'s')+r(-42,-12,22,16,'p')+l(-38,-4,-24,-4)+m(30,12,'20 %',14),
'rente-og-lan':()=>P('M-44 -14L-8 -50L28 -14V24H-44Z','p')+r(-20,2,16,22)+e(36,-26,22,22,'f')+t(36,-19,'%',20,'bd'),
'terminbelop':()=>r(-56,-52,112,76)+r(-56,-52,112,16,'f')+row(3,i=>row(4,k=>t(-42+k*28,-20+i*18,'kr',12)))+l(-36,-60,-36,-46)+l(36,-60,36,-46),
'serielan':()=>l(-58,18,58,18)+row(5,i=>r(-54+i*22,-4,18,22,'f')+r(-54+i*22,-4-(5-i)*8,18,(5-i)*8))+t(0,36,'avdrag likt',12),
'annuitetslan':()=>l(-58,18,58,18)+row(5,i=>r(-54+i*22,18-(14+i*7),18,14+i*7,'f')+r(-54+i*22,-36,18,54-(14+i*7)))+t(0,36,'terminbeløp likt',12),
'serie-mot-annuitet':()=>row(3,i=>r(-58+i*12,18-(48-i*12),10,48-i*12,'f'))+t(0,-6,'eller',13)+row(3,i=>r(22+i*12,-18,10,36,'f'))+l(-62,18,-20,18)+l(18,18,60,18),
// Statistikk
'frekvens':()=>row(4,i=>l(-48+i*12,-44,-48+i*12,-4))+l(-54,-14,-2,-34)+row(2,i=>l(16+i*12,-44,16+i*12,-4))+m(-24,20,'5',18)+m(26,20,'2',18),
'kumulativ-frekvens':()=>ax(-56,18,112,74)+P('M-56 6H-34V-12H-12V-34H10V-44H32V-48H48','n')+t(30,-60,'til saman',12),
'frekvenstabell':()=>grid(-46,-56,2,4,46,19,(i,k)=>i==0?'f':'p')+t(-23,-42,'x',13,'bd')+t(23,-42,'f',13,'bd')+row(3,i=>m(-23,-23+i*19,['1','2','3'][i],12)+m(23,-23+i*19,['4','7','2'][i],12)),
'sentralmaal':()=>l(-60,0,60,0)+[-50,-38,-30,-12,0,8,30,52].map(x=>dot(x,-8,'s')).join('')+a(-4,-46,-4,-16)+r(-40,-62,72,18,'f')+t(-4,-49,'median',12)+m(0,22,'midten',12),
'sentralmaal-fraa-tabell':()=>grid(-50,-56,3,4,34,17,(i,k)=>i==3?'f':'p')+row(3,i=>m(-33+i*34,-43,['x','f','x·f'][i],11))+m(-33,9,'Σ',13)+m(35,9,'36',11)+m(1,9,'15',11)+m(-33,-26,'1',11)+m(-33,-9,'3',11),
'velje-sentralmaal':()=>l(-60,18,60,18)+row(7,i=>r(-56+i*16,18-[50,44,30,16,8,5,30][i],14,[50,44,30,16,8,5,30][i],i<2?'f':'p'))+l(-30,-46,-30,22)+t(-30,-50,'median',11)+ld(10,-46,10,22)+t(14,-50,'snitt',11),
'spreiingsmaal':()=>l(-60,0,60,0)+[-48,-30,-22,-4,8,20,48].map(x=>dot(x,-8,'s')).join('')+P('M-48 -24V-30H48V-24','n')+r(-36,-56,72,20,'f')+t(0,-41,'breidd',13),
'kvartilar':()=>r(-58,-26,116,24)+row(3,i=>l(-29+i*29,-34,-29+i*29,6))+r(-29,-26,58,24,'f')+m(-29,24,'Q1',12)+m(0,24,'Q2',12)+m(29,24,'Q3',12),
'standardavvik':()=>l(-60,18,60,18)+fn(u=>Math.exp(-((u-.5)**2)/.025),-58,18,116,64,0,1,'n')+P('M-18 18V-12','n d')+P('M18 18V-12','n d')+r(-18,-60,36,18,'f')+t(0,-47,'± s',13),
'statistikk-digitalt':()=>grid(-60,-64,3,4,40,15,(i,k)=>k==0&&i>0?'f':'p')+row(3,i=>m(-40,-38+i*15,['4','7','9'][i],11))+r(-60,-2,120,22,'p')+m(0,14,'=MEDIAN(A:A)',12),
'samanlikne-datasett':()=>t(-50,-32,'A',13,'bd')+l(-40,-36,60,-36)+[-30,-18,-6,4,16].map(x=>dot(x,-42,'f')).join('')+t(-50,0,'B',13,'bd')+l(-40,-4,60,-4)+[-34,-8,12,36,54].map(x=>dot(x,-10,'s')).join(''),
'gruppert-materiale':()=>row(3,i=>r(-60+i*40,-40,40,26,i==1?'f':'p')+m(-40+i*40,-23,['0–10','10–20','20–30'][i],10))+row(3,i=>m(-40+i*40,4,['3','8','5'][i],14)),
'histogram':()=>l(-58,18,58,18)+row(5,i=>r(-50+i*20,18-[18,40,56,34,14][i],20,[18,40,56,34,14][i],'f')),
'gjennomsnitt-gruppert':()=>l(-58,0,58,0)+P('M-40 -10V10M40 -10V10','n')+r(-40,-26,80,16,'h')+dot(0,0,'f')+a(0,-48,0,-8)+t(0,-52,'midtpunkt',12)+m(-40,22,'10',12)+m(40,22,'20',12),
'median-gruppert':()=>ax(-56,18,112,74)+fn(u=>u<.2?u*.5:u<.6?.1+(u-.2)*1.6:.74+(u-.6)*.6,-56,18,104,74)+ld(-56,-19,-1,-19)+ld(-1,-19,-1,18)+t(-40,-25,'50 %',11),
// Datasett
'statistisk-sporsmaal':()=>e(0,-16,34,34,'f')+t(0,-2,'?',44,'bd'),
'statistisk-undersoking':()=>r(-38,-56,76,80)+r(-14,-62,28,12,'f')+row(3,i=>r(-28,-40+i*20,12,12,i<2?'f':'p')+l(-10,-34+i*20,28,-34+i*20)),
'finne-data':()=>grid(-58,-54,3,4,26,15)+e(24,-16,22,22,'f')+e(24,-16,14,14,'p')+l(40,0,58,18),
'velje-diagram':()=>e(-40,-26,18,18)+P('M-40 -26V-44A18 18 0 0 1 -24 -18Z','f')+row(3,i=>r(-12+i*10,-8-[20,32,14][i],8,[20,32,14][i]+0,'f'))+l(-14,-8,20,-8)+fn(u=>.2+.6*u*u,26,-8,32,36)+t(0,22,'kake, søyle, linje',11),
'presentere-funn':()=>r(-50,-58,100,62)+l(-30,4,-40,28)+l(30,4,40,28)+row(3,i=>r(-34+i*22,-10-[14,26,38][i],16,[14,26,38][i],'f'))+fn(u=>.1+.8*u,-38,-12,72,40,0,1,'n'),
// Geometri
'omkrets-og-areal':()=>r(-50,-44,100,56,'f')+t(0,-10,'A = g·h',15)+m(0,30,'g',13)+m(62,-12,'h',13),
'samansette-figurar':()=>P('M-50 -50H0V-10H50V24H-50Z','f')+ld(-50,-10,0,-10)+ld(0,-10,0,24)+t(-25,-26,'A₁',13)+t(-10,12,'A₂',13)+t(28,12,'A₃',13),
'sirkel':()=>e(0,-14,38,38,'f')+l(0,-14,38,-14)+dot(0,-14)+t(19,-20,'r',14)+m(0,30,'A = πr²',13),
'volum':()=>P('M-46 -24H18V22H-46Z','f')+P('M-46 -24L-26 -44H38L18 -24','p')+P('M18 -24L38 -44V2L18 22','p')+m(0,36,'V = G·h',12),
'kjegle-pyramide-kule':()=>P('M-60 18L-40 -46L-20 18','p')+e(-40,18,20,6,'p')+P('M-10 18L6 -46L24 18Z','f')+e(46,-4,18,18,'p')+P('M28 -4A18 6 0 0 0 64 -4','n'),
'pytagoras':()=>P('M-50 18H30V-46Z','f')+r(18,6,12,12,'p')+t(-12,36,'a',14)+t(44,-12,'b',14)+t(-20,-20,'c',14)+m(0,-56,'a² + b² = c²',12),
'formlikskap':()=>P('M-58 10L-40 -18L-22 10Z','f')+P('M-6 18L28 -40L62 18Z','f')+a(-24,-30,10,-44)+t(-6,-48,'· 2',13),
'formlike-trekantar':()=>P('M-60 18L-42 -16L-18 18Z','p')+P('M-6 18L24 -44L62 18Z','f')+m(-40,34,'3',12)+m(28,34,'6',12)+m(-60,-6,'2',12)+m(-4,-24,'x',14),
'maalestokk':()=>r(-56,-42,112,34,'f')+m(0,-20,'1 : 50 000',16)+row(4,i=>r(-48+i*24,4,24,10,i%2?'s':'p'))+m(0,32,'1 cm = 500 m',11),
'rekne-med-maalestokk':()=>P('M-54 -50L-20 -40L14 -52L54 -42V14L14 4L-20 16L-54 6Z','p')+dot(-34,-22,'f')+dot(30,-12,'f')+ld(-34,-22,30,-12)+r(-44,22,88,12,'f')+row(9,i=>l(-40+i*10,22,-40+i*10,28))+m(0,48,'4 cm',12),
// Frå 1P
'brok-desimal-prosent':()=>m(-46,-38,'1',16)+l(-54,-32,-38,-32)+m(-46,-14,'2',16)+m(-22,-26,'=',16)+m(8,-26,'0,5',16)+m(36,-26,'=',16)+r(-30,-6,72,24,'f')+m(6,12,'50 %',15),
'proporsjonalitet':()=>ax(-56,18,112,74)+fn(u=>u*.9,-56,18,104,74)+dot(-56,18,'f')+m(26,-2,'y = kx',13),
'funksjon-og-graf':()=>grid(-62,-50,2,4,20,16,(i,k)=>i==0?'f':'p')+m(-52,-38,'x',11)+m(-32,-38,'y',11)+ax(-10,18,70,70)+fn(u=>.15+.7*u,-10,18,64,66)+[.2,.5,.8].map(u=>dot(-10+u*64,18-(.15+.7*u)*66,'f')).join(''),
'eksponentialfunksjon-1p':()=>ax(-56,18,112,74)+fn(u=>(Math.pow(8,u)-1)/7,-56,18,104,74)+r(-30,-56,42,22,'f')+m(-9,-40,'2ˣ',16),
'potensar-og-rotter':()=>r(-58,-48,56,30,'f')+m(-30,-27,'10³',17)+r(4,-48,56,30,'p')+m(32,-27,'√16',17)+m(-30,6,'1000',14)+m(32,6,'4',14),
'einingar':()=>m(-34,-20,'1 m',18)+a(-12,-26,14,-26)+m(42,-20,'100 cm',14)+r(-36,2,72,22,'f')+m(0,18,'·100',14),
'rekneark-grunnar':()=>grid(-60,-52,4,4,30,18,(i,k)=>i==1&&k==1?'f':'p')+m(-15,-38,'A',11)+m(15,-38,'B',11)+m(-15,-20,'A1',10),
'geogebra-grunnar':()=>r(-62,-52,124,74)+r(-62,-52,124,16,'f')+m(-56,-22,'f(x)=2x',11,'start')+ax(10,14,48,46)+fn(u=>.2+.7*u,10,14,44,44),
'python-grunnar':()=>r(-60,-56,120,82,'s')+m(-50,-34,'for i in',13,'start','w')+m(-36,-15,'if i>2:',13,'start','w')+m(-22,4,'print(i)',13,'start','w')};

const $=i=>document.getElementById(i),V=$('verd'),K=$('kart'),H=$('inh'),FL=$('flate');
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const O={};
for(const k in REG){const g=REG[k];g.ty=Math.round(g.ty*SY);if(g.v)g.v=g.v.map(p=>[p[0],Math.round(p[1]*SY)]);g.rows=g.rows.map(q=>[Math.round(q[0]*SY),q[1]])}
for(const k in REG){const g=REG[k],[x0,x1]=g.x;for(const [y,ids] of g.rows){const n=ids.length,dx=(x1-x0)/n;ids.forEach((id,i)=>{const q=DATA.N[id];if(!q)return;O[id]={id,r:k,x:Math.round(x0+dx*(i+.5)),y,n:q[0],ek:q[2]===2,t:q[3],d:q[4],f:q[5],kort:KORT[id]||q[0],inn:[],ut:[],fv:[]}})}}
// Catch any node from the data that the layout forgot
for(const id in DATA.N)if(!O[id])console.warn('Manglar i kartet:',id);
for(const [p,q,ty] of DATA.K){if(!O[p]||!O[q])continue;if(ty==='f'){O[p].fv.push(q);O[q].fv.push(p)}else{O[p].inn.push(q);O[q].ut.push(p)}}
const NL=Object.keys(O);
// Labels on one or two lines
const del=s=>{if(s.includes('|')){const q=s.split('|');return [q[0]+'-',q[1]]}if(s.length<=13)return [s];const w=s.split(' ');if(w.length<2)return [s];let best=[s],d=99;for(let i=1;i<w.length;i++){const p=w.slice(0,i).join(' '),q=w.slice(i).join(' '),mx=Math.max(p.length,q.length);if(mx<d){d=mx;best=[p,q]}}return best};
const omg=o=>{const L=del(o.kort),nm=esc(o.n);if(o.ek){const w=Math.max(...L.map(s=>s.length))*8.6+22,h=L.length*20+14;return `<g class="o ek" data-id="${o.id}" tabindex="0" role="button" aria-label="${nm}, ekstra" transform="translate(${o.x} ${o.y})"><rect class="lb" x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" rx="6"/>${L.map((s,i)=>`<text class="ln" y="${-h/2+22+i*20}">${esc(s)}</text>`).join('')}</g>`}
 const y=60,w=Math.max(...L.map(s=>s.length))*10.6+20;
 return `<g class="o" data-id="${o.id}" tabindex="0" role="button" aria-label="${nm}" transform="translate(${o.x} ${o.y})"><rect class="tr" x="-80" y="-82" width="160" height="${y+L.length*23+92}"/><g transform="translate(0 -8) scale(1.15)">${D[o.id]?D[o.id]():''}</g><rect class="lb" x="${-w/2}" y="${y-17}" width="${w}" height="${L.length*23+10}" rx="6"/>${L.map((s,i)=>`<text class="ln" y="${y+5+i*23}">${esc(s)}</text>`).join('')}</g>`};
// Wobbly shared borders: the same edge gets the same wobble from both sides
const edge=(p,q)=>{const sw=p[0]>q[0]||p[0]===q[0]&&p[1]>q[1],[A,B]=sw?[q,p]:[p,q],L=Math.hypot(B[0]-A[0],B[1]-A[1]),n=Math.max(1,Math.round(L/110)),out=[];const yt=(A[0]===B[0]&&(A[0]===0||A[0]===W))||(A[1]===B[1]&&(A[1]===0||A[1]===HH));let s=(A[0]*7919+A[1]*104729+B[0]*31+B[1])%2147483647||1;const R=()=>{s=(s*16807)%2147483647;return s/2147483647-.5};for(let i=1;i<n;i++){const u=i/n,k=yt?0:R()*30;out.push([A[0]+(B[0]-A[0])*u-(B[1]-A[1])/L*k,A[1]+(B[1]-A[1])*u+(B[0]-A[0])/L*k])}return sw?out.reverse():out};
const poly=v=>{let pts=[];v.forEach((p,i)=>{pts.push(p,...edge(p,v[(i+1)%v.length]))});return 'M'+pts.map(p=>p[0].toFixed(0)+' '+p[1].toFixed(0)).join('L')+'Z'};
const sirkel=()=>{let d='';for(let i=0;i<=72;i++){const v=i*Math.PI/36,R=CR+5*Math.sin(v*3)+3*Math.cos(v*5);d+=(i?'L':'M')+(CX+R*1.03*Math.cos(v)).toFixed(1)+' '+(CY+R*Math.sin(v)).toFixed(1)}return d+'Z'};
const RK=Object.keys(REG);
const nm=k=>esc(DATA.KL[k]||k);
V.innerHTML=`<g class="R"><text class="tt" x="20" y="-70">Kart over 2P</text><text class="ts" x="820" y="-90">Matematikk du treng til pengar, data og form.</text><text class="ak" x="20" y="${HH+50}">Stipla boks: ekstra, ikkje kjerne</text></g>`
+RK.map(k=>`<path class="land r-${k}" d="${k==='forkunnskap'?sirkel():poly(REG[k].v)}"/>`).join('')+`<rect class="slor" x="-9" y="-9" width="${W+18}" height="${HH+18}"/><g id="alle" hidden></g><g id="lin"></g>`
+RK.map(k=>{const g=REG[k],an=g.mid?' text-anchor="middle"':'';return `<g class="R r-${k}"><text class="rt" x="${g.tx}" y="${g.ty}"${an}>${k==='forkunnskap'?'Frå 1P':nm(k)}</text><text class="rs" x="${g.tx}" y="${g.ty+34}"${an}>${g.s}</text>${NL.filter(i=>O[i].r===k).map(i=>omg(O[i])).join('')}</g>`}).join('')+'<g id="nr"></g>';
const EL={};V.querySelectorAll('.o').forEach(g=>EL[g.dataset.id]=g);
// Mapping status: label fill and a small sign on each node, and a bar per theme with one piece per core node
const SF={heilt:'#50A684',truleg:'#C9E5D8',ovd:'#A6D7C0',delvis:'#FDDA25',ikkje:'#fff',ukjend:'#EDEDEB'};
const sum=k=>{const ids=NL.filter(i=>O[i].r===k&&!O[i].ek),c={};ids.forEach(i=>{const v=ST[i]||'ukjend';c[v]=(c[v]||0)+1});const kan=(c.heilt||0)+(c.truleg||0)+(c.ovd||0);return {ids,c,kan,txt:c.ukjend===ids.length?'Ikkje kartlagt enno':`${kan} av ${ids.length} kan`+(c.delvis?` · ${c.delvis} på veg`:'')}};
const kartlagt=NL.some(i=>ST[i]);
for(const k of RK){if(k==='forkunnskap'||!kartlagt)continue;const g=REG[k],{ids,txt}=sum(k),w=26,tot=ids.length*w,x0=g.mid?g.tx-tot/2:g.tx,y=g.ty+48;V.querySelector('.R.r-'+k).insertAdjacentHTML('beforeend',`<g class="pb" aria-hidden="true">${ids.map((i,n)=>`<rect x="${x0+n*w}" y="${y}" width="${w-4}" height="16" rx="3" fill="${SF[ST[i]||'ukjend']}"${ST[i]==='ikkje'?' stroke-dasharray="4 3"':''}/>`).join('')}<text x="${x0+tot+12}" y="${y+15}">${txt}</text></g>`)}
for(const i in EL){const v=ST[i];if(!v)continue;EL[i].classList.add('st-'+v);EL[i].setAttribute('aria-label',`${O[i].n}: ${ETK[v]}`);EL[i].insertAdjacentHTML('beforeend',`<g class="sm s-${v}" aria-hidden="true"><circle r="13"/><text y="6">${TK[v]}</text></g>`)}
const maal=()=>{for(const i in EL){const ln=[...EL[i].querySelectorAll('.ln')],w=Math.max(...ln.map(q=>q.getComputedTextLength()))+(O[i].ek?24:22),b=EL[i].querySelector('.lb');b.setAttribute('x',-w/2);b.setAttribute('width',w);const sm=EL[i].querySelector('.sm');if(sm)sm.setAttribute('transform',`translate(${w/2-2} ${+b.getAttribute('y')})`)}};
document.fonts.load('21px Excalifont').then(maal,maal);document.fonts.ready.then(maal);maal();
const boge=(p,q)=>{const lift=o=>o.ek?0:-10,x=p.x,y=p.y+lift(p),X=q.x,Y=q.y+lift(q),dx=X-x,dy=Y-y,L=Math.hypot(dx,dy)||1,c=Math.min(70,L*.14),mx=(x+X)/2-dy/L*c,my=(y+Y)/2+dx/L*c,s=Math.min(p.ek?40:60,L*.28),s2=Math.min(q.ek?40:60,L*.28),u=Math.hypot(mx-x,my-y),v=Math.hypot(mx-X,my-Y);return `M${(x+(mx-x)/u*s).toFixed(0)} ${(y+(my-y)/u*s).toFixed(0)}Q${mx.toFixed(0)} ${my.toFixed(0)} ${(X+(mx-X)/v*s2).toFixed(0)} ${(Y+(my-Y)/v*s2).toFixed(0)}`};
$('alle').innerHTML=DATA.K.filter(k=>O[k[0]]&&O[k[1]]&&O[k[0]].r!==O[k[1]].r&&k[2]==='b').map(k=>`<path d="${boge(O[k[0]],O[k[1]])}"/>`).join('');
const strek=(ds,kl='')=>ds.map(d=>`<path class="u" d="${d}"/>`).join('')+ds.map((d,i)=>`<path class="v ${typeof kl==='function'?kl(i):kl}" d="${d}"/>`).join('');

// Camera
const X0=-20,Y0=-200,BW=W+40,BH=HH+290;
let c={x:0,y:0,s:.3},fl=0;const ro=matchMedia('(prefers-reduced-motion:reduce)');
const set=()=>V.setAttribute('transform',`translate(${c.x.toFixed(2)} ${c.y.toFixed(2)}) scale(${c.s.toFixed(4)})`);
const bd=()=>({w:FL.clientWidth,h:FL.clientHeight}),MIN=()=>Math.min(bd().w/BW,bd().h/BH)*.8;
const til=n=>{cancelAnimationFrame(fl);if(ro.matches||document.hidden){c=n;set();return}const f={...c},{w,h}=bd(),t0=performance.now(),fx=(w/2-f.x)/f.s,fy=(h/2-f.y)/f.s,tx=(w/2-n.x)/n.s,ty=(h/2-n.y)/n.s;const go=q=>{const p=Math.min(1,Math.max(0,(q-t0)/520)),k=p<.5?4*p*p*p:1-Math.pow(-2*p+2,3)/2,s=f.s*Math.pow(n.s/f.s,k),x=fx+(tx-fx)*k,y=fy+(ty-fy)*k;c={s,x:w/2-x*s,y:h/2-y*s};set();if(p<1)fl=requestAnimationFrame(go)};fl=requestAnimationFrame(go)};
const ramme=(x0,y0,x1,y1,mx=9,mi=0)=>{const {w,h}=bd(),s=Math.max(mi,Math.min(mx,w/(x1-x0),h/(y1-y0)));return {s,x:w/2-(x0+x1)/2*s,y:h/2-(y0+y1)/2*s}};
const smal=()=>bd().w<700;
const alt=()=>{const {w,h}=bd();if(smal()){const s=Math.max(w/BW,h/BH)*.9;return {s,x:w/2-(X0+BW/2)*s,y:h/2-(Y0+BH/2)*s}}const s=Math.min(w/BW,(h-64)/BH);return {s,x:w/2-(X0+BW/2)*s,y:(h-64)/2-(Y0+BH/2)*s}};
const om=(ids,v)=>{const q=ids.map(i=>O[i]);let n=ramme(Math.min(...q.map(o=>o.x))-150,Math.min(...q.map(o=>o.y))-110,Math.max(...q.map(o=>o.x))+150,Math.max(...q.map(o=>o.y))+150,1.05,smal()?.4:.3);if(v){const {w,h}=bd(),o=O[v],X=o.x*n.s+n.x,Y=o.y*n.s+n.y,p=90*n.s+10;n.x+=Math.max(0,p-X)-Math.max(0,X-(w-p));n.y+=Math.max(0,p-Y)-Math.max(0,Y+60*n.s-(h-p-50))}return n};
const zoom=(k,X,Y)=>{cancelAnimationFrame(fl);const s=Math.min(3,Math.max(MIN(),c.s*k));c={s,x:X-(X-c.x)*s/c.s,y:Y-(Y-c.y)*s/c.s};set()};
const pt=new Map;let dr=false;
K.addEventListener('pointerdown',v=>{if(v.button)return;pt.set(v.pointerId,[v.clientX,v.clientY,v.clientX,v.clientY]);if(pt.size===1)dr=false;cancelAnimationFrame(fl)});
K.addEventListener('pointermove',v=>{const p=pt.get(v.pointerId);if(!p)return;const r0=FL.getBoundingClientRect();if(pt.size===1){if(!dr&&Math.hypot(v.clientX-p[2],v.clientY-p[3])<6)return;if(!dr){dr=true;K.setPointerCapture(v.pointerId);K.classList.add('dreg')}c.x+=v.clientX-p[0];c.y+=v.clientY-p[1];p[0]=v.clientX;p[1]=v.clientY;set()}else if(pt.size===2){dr=true;const q=[...pt.entries()].find(z=>z[0]!==v.pointerId)[1],d0=Math.hypot(p[0]-q[0],p[1]-q[1]),m0=[(p[0]+q[0])/2,(p[1]+q[1])/2];p[0]=v.clientX;p[1]=v.clientY;const d1=Math.hypot(p[0]-q[0],p[1]-q[1]),m1=[(p[0]+q[0])/2,(p[1]+q[1])/2];c.x+=m1[0]-m0[0];c.y+=m1[1]-m0[1];zoom(d1/(d0||1),m1[0]-r0.left,m1[1]-r0.top)}});
const slepp=v=>{pt.delete(v.pointerId);if(!pt.size)K.classList.remove('dreg')};K.addEventListener('pointerup',slepp);K.addEventListener('pointercancel',slepp);
K.addEventListener('wheel',v=>{v.preventDefault();const r0=FL.getBoundingClientRect();if(v.ctrlKey||v.metaKey)zoom(Math.exp(-v.deltaY*(v.deltaMode?.05:Math.abs(v.deltaY)<40?.011:.003)),v.clientX-r0.left,v.clientY-r0.top);else{cancelAnimationFrame(fl);const k=v.deltaMode?24:1;c.x-=(v.shiftKey&&!v.deltaX?v.deltaY:v.deltaX)*k;c.y-=(v.shiftKey&&!v.deltaX?0:v.deltaY)*k;set()}},{passive:false});
// Tap a node to select it, tap it again or tap empty map to clear
K.addEventListener('click',v=>{if(dr){dr=false;return}const g=v.target.closest('.o');if(g)gaa(g.dataset.id===no?'':g.dataset.id);else if(no&&no!=='kart')gaa('')});
K.addEventListener('dblclick',v=>{const r0=FL.getBoundingClientRect();if(!v.target.closest('.o'))zoom(1.6,v.clientX-r0.left,v.clientY-r0.top)});
K.addEventListener('keydown',v=>{const g=v.target.closest('.o');if(g&&(v.key==='Enter'||v.key===' ')){v.preventDefault();gaa(g.dataset.id)}});
K.addEventListener('focusin',v=>{const g=v.target.closest('.o');if(g&&g.matches(':focus-visible')){const o=O[g.dataset.id],{w,h}=bd(),X=o.x*c.s+c.x,Y=o.y*c.s+c.y;if(X<60||Y<60||X>w-60||Y>h-90){c.x+=w/2-X;c.y+=h/2-Y;set()}}FL.scrollTo(0,0)});

// Panel
const tex=()=>{if(window.renderMathInElement)renderMathInElement(H,{delimiters:[{left:'$',right:'$',display:false}],throwOnError:false})};
// Every view except the start gets a bar with Back and Clear
const fill=(h,top=1)=>{H.innerHTML=(typeof top==='string'?`<div class="topp">${top}</div>`:top?`<div class="topp"><button class="sek" data-b="1">← Tilbake</button><button class="sek" data-g="">✕ Fjern markering</button></div>`:'')+h;tex()};
const merk=(val,nabo=[])=>{K.classList.toggle('fokus',!!(val.length+nabo.length));for(const i in EL){EL[i].classList.toggle('val',val.includes(i));EL[i].classList.toggle('nabo',nabo.includes(i)&&!val.includes(i))}};
const knapp=(id,w)=>`<li><button data-g="${id}" class="r-${O[id].r}"><span class="r"><i></i><b>${esc(O[id].n)}</b></span>${w?`<span>${w}</span>`:''}</button></li>`;
const liste=(tit,ids)=>ids.length?`<h3>${tit}</h3><ul class="li">${ids.map(i=>knapp(i)).join('')}</ul>`:'';
const start=()=>{merk([]);$('lin').innerHTML=$('nr').innerHTML='';
 const leg=`<div class="leg">${['heilt','ovd','delvis','ikkje'].map(v=>`<span><span class="pk s-${v}" aria-hidden="true">${TK[v]}</span>${ETK[v]}</span>`).join('')}</div>`;
 fill((kartlagt?`<h3 style="margin-top:0">Kartlegginga di</h3><div class="tl">${RK.filter(k=>k!=='forkunnskap').map(k=>{const q=sum(k);return `<button data-r="${k}"><b>${nm(k)}</b><small>${q.txt}</small><span class="bar" aria-hidden="true">${q.ids.map(i=>`<i class="s-${ST[i]||'ukjend'}"></i>`).join('')}</span></button>`}).join('')}</div>${leg}<h1 style="margin-top:22px">Kart over 2P</h1>`:`<h1>Kart over 2P</h1><div class="boks" style="margin-top:14px"><p style="margin-top:0">Kartlegg eit tema, så viser kartet kva du kan.</p><div class="akt"><a class="p1" href="./">Til kartlegginga</a></div></div>`)+`<p>${NL.filter(i=>!O[i].ek).length} kjerneomgrep og ${NL.filter(i=>O[i].ek).length} ekstra i ni område. Trykk på eit omgrep for å sjå kva det byggjer på.</p><div class="kol">${GR.map(g=>g[1].map(k=>`<button data-r="${k}" class="r-${k}"><i></i>${k==='forkunnskap'?'Frå 1P':nm(k)}</button>`).join('')).join('')}</div><div class="nav" style="position:static;padding:10px 0 0"><button class="sek" data-k="1" aria-pressed="${K.classList.contains('kjerne')}">${K.classList.contains('kjerne')?'Vis ekstra òg':'Vis berre kjernen'}</button></div><h3>Same idé, fleire stader</h3><ul class="li">${IDE.map((q,i)=>`<li><button data-g="ide-${i+1}"><b>${q[0]}</b><span class="mut">${Object.keys(q[2]).slice(0,3).map(k=>esc(O[k].n)).join(', ')} og fleire</span></button></li>`).join('')}</ul><h3>Følg noko heile vegen</h3><ul class="li">${TURAR.map((q,i)=>`<li><button data-g="tur-${i+1}"><b>${q[0]}</b><span class="mut">${q[1]} ${q[2].length} steg.</span></button></li>`).join('')}</ul><p class="mut">Dra for å flytte kartet. Trykk på eit omgrep for å markere det, og trykk på det igjen eller på tomt kart for å fjerne markeringa.</p>`,0)};
const region=k=>{const ids=NL.filter(i=>O[i].r===k);merk([],ids);$('lin').innerHTML=$('nr').innerHTML='';til(om(ids));
 fill(`<span class="lab r-${k}" style="background:var(--felt)">${k==='forkunnskap'?'Frå 1P':'Tema'}</span><h2>${k==='forkunnskap'?'Frå 1P':nm(k)}</h2><p class="mut">${REG[k].s}</p>${k==='forkunnskap'?'':`<p class="stl">${sum(k).txt}</p><div class="akt"><a class="p1" href="${kartleggLenkje(k)}">${sum(k).c.ukjend===sum(k).ids.length?'Kartlegg':'Kartlegg på nytt'}: ${nm(k)}</a></div>`}${liste('Kjerne',ids.filter(i=>!O[i].ek))}${liste('Ekstra',ids.filter(i=>O[i].ek))}`)};
const vis=id=>{const o=O[id],nb=[...o.inn,...o.ut,...o.fv];merk([id],nb);$('nr').innerHTML='';
 $('lin').innerHTML=strek(o.inn.map(n=>boge(O[n],o)).concat(o.ut.map(n=>boge(o,O[n]))))+strek(o.fv.map(n=>boge(o,O[n])),'fv');til(om([id,...nb],id));
 const p=IDE.map((q,i)=>[q,i]).filter(q=>q[0][2][id]),tu=TURAR.slice(0,3).map((q,i)=>[q,i]).filter(q=>q[0][2].some(s=>s[0]===id));
 fill(`<span class="lab r-${o.r}" style="background:var(--felt)">${o.r==='forkunnskap'?'Frå 1P':nm(o.r)}</span>${o.ek?'<span class="lab ekl">Ekstra</span>':''}<h2>${esc(o.n)}</h2>${(()=>{const v=ST[id]||'ukjend',tr=TREN.has('2P/'+id),tm=o.r!=='forkunnskap';return `<p class="stl"><span class="pk s-${v}" aria-hidden="true">${TK[v]}</span>${ETK[v]}</p><p>${esc(o.t)}</p>${tr||tm?`<div class="akt">${tr?`<a class="p1" href="${trenLenkje(id)}">${v==='heilt'||v==='ovd'?'Øv meir på dette':'Øv på dette'}</a>`:''}${tm?`<a href="${kartleggLenkje(o.r)}">${v==='ukjend'?'Kartlegg':'Kartlegg på nytt'}: ${nm(o.r)}</a>`:''}</div>`:''}`})()}`
 +(o.d?`<details><summary>Døme</summary><div><p>${esc(o.d)}</p></div></details>`:'')+(o.f?`<details><summary>Vanleg feil</summary><div><p>${esc(o.f)}</p></div></details>`:'')
 +liste('Byggjer på',o.inn)+liste('Blir brukt i',o.ut)+liste('Lett å blande med',o.fv)
 +(p.length||tu.length?`<h3>Del av noko større</h3><ul class="li">${p.map(([q,i])=>`<li><button data-g="ide-${i+1}"><b>${q[0]}</b><span>${q[2][id]}</span></button></li>`).join('')}${tu.map(([q,i])=>`<li><button data-g="tur-${i+1}"><b>${q[0]}</b><span>Reise i ${q[2].length} steg</span></button></li>`).join('')}</ul>`:''))};
const kna=(f,n,a1,a2)=>`<div class="nav"><button class="sek" data-g="${f}"${f?'':' disabled'}>${a1}</button><button class="pri" data-g="${n}"${n?'':' disabled'}>${a2}</button></div>`;
const ide=n=>{const q=IDE[n],ids=Object.keys(q[2]);merk([],ids);$('nr').innerHTML='';
 const inn=[ids[0]],ds=[];while(inn.length<ids.length){let mm=[1e9];for(const x of inn)for(const y of ids)if(!inn.includes(y)){const d=Math.hypot(O[x].x-O[y].x,O[x].y-O[y].y);if(d<mm[0])mm=[d,x,y]}inn.push(mm[2]);ds.push(boge(O[mm[1]],O[mm[2]]))}
 $('lin').innerHTML=strek(ds);til(om(ids));
 fill(`<span class="lab" style="background:var(--sub)">Same idé, fleire stader</span><h2>${q[0]}</h2><p>${q[1]}</p><h3>Her finn du han att</h3><ul class="li">${ids.map(k=>knapp(k,q[2][k])).join('')}</ul>${kna(n>0?'ide-'+n:'',n<IDE.length-1?'ide-'+(n+2):'','Førre idé','Neste idé')}`)};
let steg=0;
const tur=(n,fly=1)=>{const q=TURAR[n],S=q[2];merk([S[steg][0]],S.map(s=>s[0]));
 const ds=S.slice(1).map((s,i)=>boge(O[S[i][0]],O[s[0]]));$('lin').innerHTML=strek(ds,i=>i<steg?'':'kj');
 $('nr').innerHTML=S.map((s,i)=>`<g class="nr${i===steg?' no':''}" transform="translate(${O[s[0]].x-(O[s[0]].ek?0:66)} ${O[s[0]].y-(O[s[0]].ek?34:56)})"><circle r="${i===steg?23:18}"/><text y="7">${i+1}</text></g>`).join('');
 if(fly)til(om([...new Set([S[Math.max(0,steg-1)][0],S[steg][0],S[Math.min(S.length-1,steg+1)][0]])],S[steg][0]));
 const cur=S[steg],tx=n===3?esc(cur[1]):cur[1],sist=steg===S.length-1;
 fill(`<span class="lab" style="background:var(--sub)">Reise i ${S.length} steg</span><h2>${q[0]}</h2><p class="mut">${q[1]} Bla med Førre og Neste, og følg tala på kartet.</p>
 <div class="kst"><div class="kh"><i>${steg+1}</i><span class="mut">Steg ${steg+1} av ${S.length}</span></div><h3>${esc(O[cur[0]].n)}</h3><p>${tx}</p><button class="lm" data-g="${cur[0]}">Les meir om ${esc(O[cur[0]].n)} →</button></div>
 <details><summary>Alle stega</summary><div><ul class="li">${S.map((s,i)=>`<li><button class="st" data-s="${i}"${i===steg?' aria-current="step"':''}><i>${i+1}</i><span><b>${esc(O[s[0]].n)}</b></span></button></li>`).join('')}</ul></div></details>`,`<button class="sek x" data-g="" aria-label="Avslutt reisa">✕</button><button class="sek" data-s="${steg-1}"${steg?'':' disabled'}>← Førre</button>${sist?`<button class="pri" data-g="">Ferdig</button>`:`<button class="pri" data-s="${steg+1}">Neste →</button>`}`);
 TS[n]=steg};
const TS={};
// Routes: #id, #ide-1, #tur-1, #tema-prosent
let no='';
const SP=[];
const rute=()=>{const h=location.hash.slice(1);if(SP[SP.length-1]!==h){if(SP[SP.length-2]===h)SP.pop();else SP.push(h)}no=h;$('sok').value='';const mt=/^(ide|tur)-(\d)$/.exec(h),rg=/^tema-(.+)$/.exec(h);
 H.scrollTop=0;if(O[h])vis(h);else if(rg&&REG[rg[1]])region(rg[1]);else if(mt&&(mt[1]==='ide'?IDE:TURAR)[mt[2]-1]){if(mt[1]==='ide')ide(mt[2]-1);else{steg=TS[mt[2]-1]||0;tur(mt[2]-1)}}else{start();til(alt())}};
const gaa=h=>{if(document.body.classList.contains('smal')&&h)panel(1);if(h===no&&h)return rute();if(location.hash.slice(1)===h)rute();else location.hash=h||'kart'};
addEventListener('hashchange',rute);
H.addEventListener('click',v=>{const g=v.target.closest('[data-g],[data-s],[data-r],[data-k],[data-b]');if(!g||g.disabled)return;if(g.dataset.b){const f=SP[SP.length-2];if(f!==undefined&&f!=='kart'){SP.pop();SP.pop();gaa(f)}else{SP.length=0;gaa('')}return}if(g.dataset.k){$('kj').click();start();return}if(g.dataset.r){gaa('tema-'+g.dataset.r);return}if(g.dataset.s!==undefined){steg=+g.dataset.s;H.scrollTop=0;tur(+no.slice(4)-1);const z=H.querySelector('.nav .pri:not(:disabled)');if(z&&g.closest('.nav'))z.focus({preventScroll:true})}else{gaa(g.dataset.g);H.focus({preventScroll:true})}});
const panel=p=>{document.body.classList.toggle('smal',!p);$('opna').hidden=!!p};
$('lukk').onclick=()=>{panel(0);if(!no||no==='kart')til(alt())};$('opna').onclick=()=>{panel(1);if(!no||no==='kart')til(alt())};
$('inn').onclick=()=>zoom(1.35,bd().w/2,bd().h/2);$('utz').onclick=()=>zoom(1/1.35,bd().w/2,bd().h/2);$('heile').onclick=()=>gaa('');
$('web').onclick=()=>{const a1=$('alle'),p=a1.hasAttribute('hidden');a1.toggleAttribute('hidden',!p);$('web').setAttribute('aria-pressed',p)};
$('mk').onclick=()=>{const p=K.classList.toggle('mk');$('mk').setAttribute('aria-pressed',p)};
if(!kartlagt)$('mk').hidden=true;
$('kj').onclick=()=>{const p=!K.classList.contains('kjerne');K.classList.toggle('kjerne',p);$('kj').setAttribute('aria-pressed',p)};
const norm=s=>s.toLowerCase();
$('sok').oninput=()=>{const s=norm($('sok').value.trim());if(!s)return rute();const f=o=>norm(o.n).startsWith(s)?0:norm(o.n+' '+o.kort).includes(s)?1:norm(o.t).includes(s)?2:9,L=Object.values(O).map(o=>[f(o),o]).filter(q=>q[0]<9).sort((p,q)=>p[0]-q[0]).slice(0,12);merk([],L.map(q=>q[1].id));$('lin').innerHTML=$('nr').innerHTML='';fill(`<h2>${L.length?L.length+' treff':'Ingen treff'}</h2>${L.length?'':'<p>Prøv eit anna ord.</p>'}<ul class="li" style="margin-top:16px">${L.map(q=>knapp(q[1].id)).join('')}</ul>`)};
$('sok').onkeydown=v=>{if(v.key==='Enter'){const g=H.querySelector('[data-g]');if($('sok').value.trim()&&g)gaa(g.dataset.g)}else if(v.key==='Escape'){$('sok').value='';rute()}};
addEventListener('keydown',v=>{if(v.target.matches('input')||v.ctrlKey||v.metaKey||v.altKey)return;if(v.key==='/'){v.preventDefault();panel(1);$('sok').focus()}else if(v.key==='Escape')gaa('');else if(/^tur-/.test(no)&&(v.key==='ArrowRight'||v.key==='ArrowLeft')){const n=steg+(v.key==='ArrowRight'?1:-1);if(TURAR[+no.slice(4)-1][2][n]){steg=n;tur(+no.slice(4)-1)}}});
let fb=0;const obs=new ResizeObserver(()=>{const w=bd().w;if(w&&Math.abs(w-fb)>40&&(!no||no==='kart')){c=alt();set()}fb=w});obs.observe(FL);
window.addEventListener('load',tex);
c=alt();set();rute();
