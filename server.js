const http=require('http'),fs=require('fs'),path=require('path'),{WebSocketServer}=require('ws');
const PORT=process.env.PORT||3000,ADMIN_PW=process.env.ADMIN_PW||'admin123';
const W=2400,H=1600,R=14,MAX=6,cols=['#ff5a5f','#4dabf7','#51cf66','#fcc419','#cc5de8','#ff922b'];
const WP=[
 {n:'Pistolet',cd:380,dmg:18,spd:600,life:1,pel:1,spr:.01},
 {n:'Fusil d’assaut',cd:120,dmg:11,spd:700,life:1.2,pel:1,spr:.04},
 {n:'Fusil à pompe',cd:850,dmg:9,spd:520,life:.45,pel:7,spr:.16},
 {n:'Sniper',cd:1400,dmg:75,spd:1300,life:1.5,pel:1,spr:0},
 {n:'Mitraillette',cd:75,dmg:7,spd:620,life:.8,pel:1,spr:.08}];
const RN=['Commun','Rare','Épique','Légendaire'],RM=[1,1.1,1.2,1.35],RC=['#d0d0d0','#4dabf7','#b266ff','#ffc53d'];
// [x,y,w,h,type] type 0 mur,1 caisse,2 arbre,3 tour
const walls=[];
const house=(x,y,north)=>{walls.push([x,y,16,160,0],[x+184,y,16,160,0]);
 if(north){walls.push([x,y+144,200,16,0],[x,y,70,16,0],[x+130,y,70,16,0])}else{walls.push([x,y,200,16,0],[x,y+144,70,16,0],[x+130,y+144,70,16,0])}};
[[200,200,0],[800,300,0],[1700,300,1],[1500,700,0],[1800,1100,1],[300,1100,1],[1000,1250,0],[400,650,1],[2050,650,0],[1250,150,1]].forEach(h=>house(...h));
[[1140,740,120,120,3],[600,420,100,100,3],[2000,880,100,100,3],[900,980,100,100,3]].forEach(w=>walls.push(w));
let sd=12345;const rnd=()=>(sd=(sd*16807)%2147483647)/2147483647;
const freeAt=(x,y,w,h)=>x>90&&y>90&&x+w<W-90&&y+h<H-90&&!walls.some(([a,b,c,d])=>x<a+c+70&&x+w>a-70&&y<b+d+70&&y+h>b-70);
for(let n=0,c=0;n<2000&&c<24;n++){const z=36+Math.floor(rnd()*20),x=Math.floor(rnd()*W),y=Math.floor(rnd()*H);if(freeAt(x,y,z,z)){walls.push([x,y,z,z,1]);c++}}
for(let n=0,c=0;n<3000&&c<55;n++){const x=Math.floor(rnd()*W),y=Math.floor(rnd()*H);if(freeAt(x,y,30,30)){walls.push([x,y,30,30,2]);c++}}
const wallHit=(x,y,r)=>x<r||y<r||x>W-r||y>H-r||walls.some(([a,b,w,h])=>{const cx=Math.max(a,Math.min(x,a+w)),cy=Math.max(b,Math.min(y,b+h));return (x-cx)**2+(y-cy)**2<r*r});
const srv=http.createServer((q,s)=>{s.setHeader('content-type','text/html;charset=utf-8');s.end(fs.readFileSync(path.join(__dirname,'index.html')))});
const wss=new WebSocketServer({server:srv});
const players=new Map();let bullets=[],bans=new Set(),mods=new Set(),lock=false,nid=0,feed=[];
const send=(ws,o)=>ws.readyState===1&&ws.send(JSON.stringify(o));
function spawn(p){do{p.x=40+Math.random()*(W-80);p.y=40+Math.random()*(H-80)}while(wallHit(p.x,p.y,R+10));p.h=100;p.sh=0;p.w=0;p.r=0;p.al=1;p.z=0;p.vz=0}
const num=(v,m)=>Math.max(-m,Math.min(m,+v||0));
const pks=[];
function rndPk(o){const q=Math.random();o.t=q<.6?0:q<.8?1:2;o.w=o.t===0?1+Math.floor(Math.random()*4):0;
 const z=Math.random();o.r=o.t?0:(z<.5?0:z<.8?1:z<.95?2:3);
 do{o.x=40+Math.random()*(W-80);o.y=40+Math.random()*(H-80)}while(wallHit(o.x,o.y,22));o.on=1}
for(let i=0;i<30;i++){const o={id:i};rndPk(o);pks.push(o)}
wss.on('connection',ws=>{let p=null;
 ws.on('message',raw=>{let m;try{m=JSON.parse(raw)}catch{return}
  if(m.t==='join'&&!p){const uid=String(m.uid||'').slice(0,40),adm=m.pw&&m.pw===ADMIN_PW;
   if(bans.has(uid)&&!adm)return send(ws,{t:'err',m:'Tu es banni.'});
   if(lock&&!adm&&!mods.has(uid))return send(ws,{t:'err',m:'La salle est verrouillée.'});
   if(players.size>=MAX)return send(ws,{t:'err',m:'Salle pleine (6 joueurs max).'});
   const used=[...players.values()].map(x=>x.c);
   p={id:++nid,uid,ws,n:String(m.n||'Joueur').replace(/[<>]/g,'').slice(0,14)||'Joueur',c:cols.find(c=>!used.includes(c))||cols[0],k:0,d:0,adm,rs:0,ft:0,inp:{dx:0,dy:0,a:0,f:0,j:0}};
   spawn(p);players.set(p.id,p);send(ws,{t:'you',id:p.id,adm,map:{W,H,walls},wp:WP.map(w=>w.n),rn:RN,rc:RC});return}
  if(!p)return;
  if(m.t==='in'){p.inp={dx:num(m.dx,1),dy:num(m.dy,1),a:num(m.a,7),f:m.f?1:0,j:m.j?1:0}}
  if(m.t==='cmd'){const t=players.get(m.id),isMod=p.adm||mods.has(p.uid);
   if(m.act==='lock'&&p.adm)lock=!lock;
   if(m.act==='unban'&&p.adm)bans.clear();
   if(m.act==='reset'&&p.adm)players.forEach(x=>x.k=x.d=0);
   if(!t||t===p)return;
   if(m.act==='kick'&&isMod&&(p.adm||!(t.adm||mods.has(t.uid)))){send(t.ws,{t:'err',m:'Tu as été exclu.'});t.ws.close()}
   if(m.act==='ban'&&p.adm&&!t.adm){bans.add(t.uid);send(t.ws,{t:'err',m:'Tu as été banni.'});t.ws.close()}
   if(m.act==='mod'&&p.adm&&!t.adm){mods.has(t.uid)?mods.delete(t.uid):mods.add(t.uid)}}});
 ws.on('close',()=>{if(p)players.delete(p.id)})});
const dt=1/30;
function hurt(p,b,now){let d=b.d;if(p.sh>0){const a=Math.min(p.sh,d);p.sh-=a;d-=a}p.h-=d;
 if(p.h<=0){p.al=0;p.d++;p.rs=now+3000;p.sh=0;const o=players.get(b.o);if(o)o.k++;feed.push({t:'kf',a:o?o.n:'?',v:p.n,w:WP[b.w].n})}}
setInterval(()=>{const now=Date.now();
 for(const o of pks)if(!o.on&&now>o.rs)rndPk(o);
 for(const p of players.values()){if(!p.al){if(now>p.rs)spawn(p);continue}
  let{dx,dy,a,f}=p.inp;const l=Math.hypot(dx,dy);if(l>1){dx/=l;dy/=l}
  const nx=p.x+dx*320*dt,ny=p.y+dy*320*dt;if(!wallHit(nx,p.y,R))p.x=nx;if(!wallHit(p.x,ny,R))p.y=ny;p.a=a;
  if(p.inp.j&&p.z===0)p.vz=8.9;if(p.z>0||p.vz>0){p.vz-=22*dt;p.z+=p.vz*dt;if(p.z<=0){p.z=0;p.vz=0}}
  const wp=WP[p.w];
  if(f&&now-p.ft>wp.cd){p.ft=now;for(let i=0;i<wp.pel;i++){const aa=a+(Math.random()-.5)*2*wp.spr;
   bullets.push({o:p.id,w:p.w,x:p.x+Math.cos(a)*22,y:p.y+Math.sin(a)*22,vx:Math.cos(aa)*wp.spd,vy:Math.sin(aa)*wp.spd,l:wp.life,a:aa,c:RC[p.r],d:wp.dmg*RM[p.r],z:p.z+1.5})}}
  for(const o of pks){if(!o.on||Math.hypot(o.x-p.x,o.y-p.y)>32)continue;let ok=0;
   if(o.t===0&&(p.w!==o.w||o.r>p.r)){p.w=o.w;p.r=o.r;ok=1}
   else if(o.t===1&&p.sh<100){p.sh=Math.min(100,p.sh+50);ok=1}
   else if(o.t===2&&p.h<100){p.h=Math.min(100,p.h+40);ok=1}
   if(ok){o.on=0;o.rs=now+20000}}}
 bullets=bullets.filter(b=>{const n=Math.max(1,Math.ceil(Math.hypot(b.vx,b.vy)*dt/10)),sx=b.vx*dt/n,sy=b.vy*dt/n;
  for(let i=0;i<n;i++){b.x+=sx;b.y+=sy;if(wallHit(b.x,b.y,2))return false;
   for(const p of players.values()){if(p.id===b.o||!p.al||Math.hypot(p.x-b.x,p.y-b.y)>R+4||Math.abs(b.z-(p.z+1.2))>1.1)continue;hurt(p,b,now);return false}}
  b.l-=dt;return b.l>0});
 const st=JSON.stringify({t:'s',lock,
  p:[...players.values()].map(p=>[p.id,p.n,Math.round(p.x),Math.round(p.y),+p.a.toFixed(2),Math.round(p.h),p.al,p.k,p.d,p.adm?2:mods.has(p.uid)?1:0,p.c,p.w,p.r,Math.round(p.sh),+p.z.toFixed(2)]),
  b:bullets.map(b=>[Math.round(b.x),Math.round(b.y),b.c,+b.a.toFixed(2),+b.z.toFixed(2)]),
  pk:pks.filter(o=>o.on).map(o=>[o.id,o.t,o.w,o.r,Math.round(o.x),Math.round(o.y)])});
 const fd=feed.map(e=>JSON.stringify(e));feed=[];
 for(const p of players.values())if(p.ws.readyState===1){p.ws.send(st);fd.forEach(x=>p.ws.send(x))}},1000/30);
srv.listen(PORT,()=>console.log('Arène sur le port '+PORT));
