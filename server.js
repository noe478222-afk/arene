const http=require('http'),fs=require('fs'),path=require('path'),{WebSocketServer}=require('ws');
const PORT=process.env.PORT||3000,ADMIN_PW=process.env.ADMIN_PW||'admin123';
const W=800,H=500,R=14,MAX=6,cols=['#ff5a5f','#4dabf7','#51cf66','#fcc419','#cc5de8','#ff922b'];
const walls=[[360,200,80,100],[120,90,20,120],[660,290,20,120],[200,370,120,20],[480,90,120,20]];
const wallHit=(x,y,r)=>x<r||y<r||x>W-r||y>H-r||walls.some(([a,b,w,h])=>{const cx=Math.max(a,Math.min(x,a+w)),cy=Math.max(b,Math.min(y,b+h));return (x-cx)**2+(y-cy)**2<r*r});
const srv=http.createServer((q,s)=>{s.setHeader('content-type','text/html;charset=utf-8');s.end(fs.readFileSync(path.join(__dirname,'index.html')))});
const wss=new WebSocketServer({server:srv});
const players=new Map();let bullets=[],bans=new Set(),mods=new Set(),lock=false,nid=0;
const send=(ws,o)=>ws.readyState===1&&ws.send(JSON.stringify(o));
function spawn(p){do{p.x=40+Math.random()*(W-80);p.y=40+Math.random()*(H-80)}while(wallHit(p.x,p.y,R+10));p.h=100;p.al=1}
const num=(v,m)=>Math.max(-m,Math.min(m,+v||0));
wss.on('connection',ws=>{let p=null;
 ws.on('message',raw=>{let m;try{m=JSON.parse(raw)}catch{return}
  if(m.t==='join'&&!p){const uid=String(m.uid||'').slice(0,40),adm=m.pw&&m.pw===ADMIN_PW;
   if(bans.has(uid)&&!adm)return send(ws,{t:'err',m:'Tu es banni.'});
   if(lock&&!adm&&!mods.has(uid))return send(ws,{t:'err',m:'La salle est verrouillée.'});
   if(players.size>=MAX)return send(ws,{t:'err',m:'Salle pleine (6 joueurs max).'});
   const used=[...players.values()].map(x=>x.c);
   p={id:++nid,uid,ws,n:String(m.n||'Joueur').replace(/[<>]/g,'').slice(0,14)||'Joueur',c:cols.find(c=>!used.includes(c))||cols[0],k:0,d:0,adm,rs:0,ft:0,inp:{dx:0,dy:0,a:0,f:0}};
   spawn(p);players.set(p.id,p);send(ws,{t:'you',id:p.id,adm});return}
  if(!p)return;
  if(m.t==='in'){p.inp={dx:num(m.dx,1),dy:num(m.dy,1),a:num(m.a,7),f:m.f?1:0}}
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
setInterval(()=>{const now=Date.now();
 for(const p of players.values()){if(!p.al){if(now>p.rs)spawn(p);continue}
  let{dx,dy,a,f}=p.inp;const l=Math.hypot(dx,dy);if(l>1){dx/=l;dy/=l}
  const nx=p.x+dx*220*dt,ny=p.y+dy*220*dt;if(!wallHit(nx,p.y,R))p.x=nx;if(!wallHit(p.x,ny,R))p.y=ny;p.a=a;
  if(f&&now-p.ft>260){p.ft=now;bullets.push({o:p.id,x:p.x+Math.cos(a)*20,y:p.y+Math.sin(a)*20,vx:Math.cos(a)*560,vy:Math.sin(a)*560,l:1.1,c:p.c})}}
 bullets=bullets.filter(b=>{b.x+=b.vx*dt;b.y+=b.vy*dt;b.l-=dt;if(b.l<=0||wallHit(b.x,b.y,2))return false;
  for(const p of players.values()){if(p.id===b.o||!p.al||Math.hypot(p.x-b.x,p.y-b.y)>R+4)continue;
   p.h-=20;if(p.h<=0){p.al=0;p.d++;p.rs=now+2500;const o=players.get(b.o);if(o)o.k++}return false}return true});
 const st=JSON.stringify({t:'s',lock,p:[...players.values()].map(p=>[p.id,p.n,Math.round(p.x),Math.round(p.y),+p.a.toFixed(2),p.h,p.al,p.k,p.d,p.adm?2:mods.has(p.uid)?1:0,p.c]),b:bullets.map(b=>[Math.round(b.x),Math.round(b.y),b.c])});
 for(const p of players.values())if(p.ws.readyState===1)p.ws.send(st)},1000/30);
srv.listen(PORT,()=>console.log('Arène sur le port '+PORT));
