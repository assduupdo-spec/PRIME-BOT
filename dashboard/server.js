require('dotenv').config();
const express=require('express');
const session=require('express-session');
const crypto=require('node:crypto');
const {db,ensureSettings}=require('../src/utils');
const app=express();
const port=Number(process.env.DASHBOARD_PORT||3000);
const redirect=`${process.env.DASHBOARD_URL||'http://localhost:3000'}/callback`;
app.use(express.urlencoded({extended:false}));
app.use(session({secret:process.env.SESSION_SECRET||'replace-me',resave:false,saveUninitialized:false,cookie:{httpOnly:true,sameSite:'lax',secure:redirect.startsWith('https://')}}));
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
app.get('/',(req,res)=>{
 if(!process.env.DISCORD_CLIENT_SECRET||!process.env.CLIENT_ID) return res.send(page('إعداد لوحة PRIME','أضف DISCORD_CLIENT_SECRET و CLIENT_ID و DASHBOARD_URL في ملف .env.'));
 if(!req.session.user) return res.send(page('PRIME BOT','لوحة تحكم عربية لإدارة إعدادات السيرفر.',`<a class="btn" href="/login">تسجيل الدخول عبر Discord</a>`));
 const guilds=req.session.guilds||[];
 const cards=guilds.map(g=>`<section><h3>${esc(g.name)}</h3><form method="post" action="/settings"><input type="hidden" name="guild_id" value="${esc(g.id)}"><label>روم الترحيب (ID)</label><input name="welcome_channel" placeholder="Channel ID"><label>نص الترحيب</label><input name="welcome_text" placeholder="{user} في {server}"><label>روم اللوق (ID)</label><input name="log_channel" placeholder="Channel ID"><button>حفظ الإعدادات</button></form></section>`).join('') || 'لا توجد سيرفرات تملك فيها صلاحية الإدارة.';
 res.send(page('لوحة PRIME',`مرحبًا ${esc(req.session.user.username)}`,cards + `<a href="/logout">تسجيل الخروج</a>`));
});
app.get('/login',(req,res)=>{const state=crypto.randomBytes(16).toString('hex');req.session.state=state;res.redirect('https://discord.com/oauth2/authorize?'+new URLSearchParams({client_id:process.env.CLIENT_ID,redirect_uri:redirect,response_type:'code',scope:'identify guilds',state}));});
app.get('/callback',async(req,res)=>{
 try{
  if(!req.query.code||req.query.state!==req.session.state) return res.status(400).send('OAuth state غير صحيح');
  const token=await fetch('https://discord.com/api/oauth2/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:process.env.CLIENT_ID,client_secret:process.env.DISCORD_CLIENT_SECRET,grant_type:'authorization_code',code:req.query.code,redirect_uri:redirect})}).then(r=>r.json());
  if(!token.access_token) return res.status(400).send('فشل تسجيل الدخول');
  const headers={Authorization:`Bearer ${token.access_token}`};
  const [user,guilds]=await Promise.all([fetch('https://discord.com/api/users/@me',{headers}).then(r=>r.json()),fetch('https://discord.com/api/users/@me/guilds',{headers}).then(r=>r.json())]);
  req.session.user=user;req.session.guilds=Array.isArray(guilds)?guilds.filter(g=>(Number(g.permissions)&0x20)===0x20 || (Number(g.permissions)&0x8)===0x8):[];
  res.redirect('/');
 }catch(e){console.error(e);res.status(500).send('خطأ في OAuth');}
});
app.post('/settings',(req,res)=>{
 if(!req.session.user) return res.status(401).send('سجل الدخول أولًا');
 const g=(req.session.guilds||[]).find(x=>x.id===req.body.guild_id);
 if(!g) return res.status(403).send('غير مصرح');
 ensureSettings(g.id);
 db.prepare('UPDATE settings SET welcome_channel=?,welcome_text=?,log_channel=? WHERE guild_id=?').run(req.body.welcome_channel||null,req.body.welcome_text||'ياهلا {user} في {server}',req.body.log_channel||null,g.id);
 res.redirect('/');
});
app.get('/logout',(req,res)=>req.session.destroy(()=>res.redirect('/')));
function page(title,body,extra=''){return `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(title)}</title><style>body{margin:0;background:#111;color:#eee;font:16px system-ui;padding:28px}main{max-width:850px;margin:auto}h1{color:#d6b66b}section{background:#202020;border:1px solid #444;padding:18px;border-radius:14px;margin:18px 0}input{display:block;width:95%;padding:12px;margin:8px 0 16px;background:#111;color:#fff;border:1px solid #555;border-radius:8px}button,.btn{background:#c9a44c;color:#111;padding:12px 18px;border:0;border-radius:8px;font-weight:bold;text-decoration:none}a{color:#e3c778}</style><main><h1>${esc(title)}</h1><p>${body}</p>${extra}</main></html>`}
app.listen(port,()=>console.log(`Dashboard: ${redirect.replace('/callback','')}`));
