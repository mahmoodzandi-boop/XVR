import {randomUUID} from 'node:crypto'
import {createServer} from 'node:http'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {WebSocketServer,WebSocket} from 'ws'
import {createServer as createViteServer} from 'vite'
const root=path.dirname(fileURLToPath(import.meta.url)), store=path.join(root,'server-data')
await mkdir(store,{recursive:true})
const users=[{"id": "p01", "name": "امیرعلی رضاییان", "nickname": "بست پلیر", "role": "captain", "playerId": "p01", "captainRank": 2, "pin": "5831"}, {"id": "p02", "name": "سامیار زندی", "nickname": "تانک مرکز", "role": "admin", "isOwner": true, "playerId": "p02", "captainRank": 1, "pin": "7462"}, {"id": "p03", "name": "حسام قربانی", "nickname": "موشک‌زن", "role": "captain", "playerId": "p03", "captainRank": 3, "pin": "3916"}, {"id": "p04", "name": "احسان قربانی", "nickname": "نیم‌وجبی جادویی", "role": "player", "playerId": "p04", "captainRank": null, "pin": "8254"}, {"id": "p05", "name": "علیرضا داداش‌پور", "nickname": "غول دفاع", "role": "player", "playerId": "p05", "captainRank": null, "pin": "6149"}, {"id": "p06", "name": "یاسین همراهی", "nickname": "ستاره کوچک", "role": "player", "playerId": "p06", "captainRank": null, "pin": "2758"}, {"id": "p07", "name": "امیررضا کردورکانه", "nickname": "پدافند کوچولو", "role": "player", "playerId": "p07", "captainRank": null, "pin": "9362"}, {"id": "p08", "name": "حسام کردورکانه", "nickname": "باتجربه قوی", "role": "player", "playerId": "p08", "captainRank": null, "pin": "4827"}, {"id": "p09", "name": "پویان ظرافتی", "nickname": "فرفره طلایی", "role": "player", "playerId": "p09", "captainRank": null, "pin": "7315"}, {"id": "p10", "name": "پارسا ظرافتی", "nickname": "دینامیت", "role": "player", "playerId": "p10", "captainRank": null, "pin": "6043"}, {"id": "p11", "name": "مهدی لطفی", "nickname": "دیوار خاموش", "role": "player", "playerId": "p11", "captainRank": null, "pin": "2486"}, {"id": "p12", "name": "مبین محمدی", "nickname": "ستاره کوچولو", "role": "player", "playerId": "p12", "captainRank": null, "pin": "9153"}, {"id": "p13", "name": "سامیار جواهری", "nickname": "پرحرف کوچیک", "role": "player", "playerId": "p13", "captainRank": null, "pin": "5728"}, {"id": "p14", "name": "ارسلان ترکاشوند", "nickname": "سنگر دفاعی", "role": "player", "playerId": "p14", "captainRank": null, "pin": "8361"}, {"id": "p15", "name": "محمدمهدی احمدی", "nickname": "شاه‌مهره", "role": "player", "playerId": "p15", "captainRank": null, "pin": "4295"}, {"id": "p16", "name": "امیررضا رجبی", "nickname": "تخس طلایی", "role": "player", "playerId": "p16", "captainRank": null, "pin": "6832"}, {"id": "p17", "name": "محمد علی محمدی", "nickname": "جادوگر چپ‌پا", "role": "player", "playerId": "p17", "captainRank": null, "pin": "1574"}, {"id": "coach-abolfazl", "name": "ابوالفضل نصرتی", "nickname": "سرمربی", "role": "coach", "pin": "9047"}]
const tokens=new Map(), msgFile=path.join(store,'messages.json')
let messages=[]
try{messages=JSON.parse(await readFile(msgFile,'utf8'))}catch{}
const json=(res,status,obj)=>{res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store'});res.end(JSON.stringify(obj))}
const readBody=async req=>{let s='';for await(const c of req)s+=c;return JSON.parse(s||'{}')}
const vite=await createViteServer({server:{middlewareMode:true},appType:'spa'})
const server=createServer(async(req,res)=>{
 const url=new URL(req.url||'/',`http://${req.headers.host||'localhost'}`)
 try{
  if(req.method==='POST'&&url.pathname==='/api/login'){
   const {name,pin}=await readBody(req),u=users.find(x=>x.name===String(name||'').trim()&&x.pin===String(pin||''))
   if(!u)return json(res,401,{error:'نام کامل یا رمز ورود نادرست است.'})
   const token=randomUUID()+randomUUID();tokens.set(token,{...u})
   const {pin:_,...safe}=u;return json(res,200,{user:safe,token})
  }
  if(url.pathname==='/api/messages'&&req.method==='GET'){
   const token=url.searchParams.get('token'),u=tokens.get(token)
   if(!u)return json(res,401,{error:'نشست معتبر نیست؛ دوباره وارد شوید.'})
   return json(res,200,{messages:messages.slice(-250)})
  }
  if(url.pathname.startsWith('/api/'))return json(res,404,{error:'مسیر پیدا نشد.'})
  vite.middlewares(req,res)
 }catch(e){console.error(e);json(res,500,{error:'خطای داخلی سرور.'})}
})
const wss=new WebSocketServer({noServer:true})
server.on('upgrade',(req,socket,head)=>{
 const url=new URL(req.url||'/',`http://${req.headers.host||'localhost'}`)
 if(url.pathname!=='/ws'||!tokens.has(url.searchParams.get('token')||'')){socket.destroy();return}
 wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req))
})
wss.on('connection',(ws,req)=>{
 const url=new URL(req.url||'/',`http://${req.headers.host||'localhost'}`),user=tokens.get(url.searchParams.get('token'))
 ws.send(JSON.stringify({type:'history',messages:messages.slice(-250)}))
 ws.on('message',async raw=>{
  try{
   const body=JSON.parse(raw.toString());if(body.type!=='message')return
   const text=String(body.text||'').trim().slice(0,1500);if(!text)return
   const item={id:randomUUID(),senderId:user.id,senderName:user.name,senderRole:user.role,text,createdAt:new Date().toISOString()}
   messages.push(item);messages=messages.slice(-1000)
   await writeFile(msgFile,JSON.stringify(messages,null,2))
   const packet=JSON.stringify({type:'message',message:item})
   for(const client of wss.clients)if(client.readyState===WebSocket.OPEN)client.send(packet)
  }catch{}
 })
})
const port=Number(process.env.PORT||8787)
server.listen(port,'0.0.0.0',()=>console.log(`XVR running on http://0.0.0.0:${port}`))
