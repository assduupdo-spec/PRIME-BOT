require('dotenv').config();
const { Client, GatewayIntentBits, Partials, Events, ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, ModalBuilder, TextInputBuilder, TextInputStyle, ChannelType, PermissionFlagsBits, AttachmentBuilder } = require('discord.js');
const { db, ensureSettings, sendLog, isAdmin, isStaff, fill, safeReply } = require('./src/utils');
const commands = require('./src/commands');
const client = new Client({intents:[GatewayIntentBits.Guilds,GatewayIntentBits.GuildMembers,GatewayIntentBits.GuildMessages,GatewayIntentBits.MessageContent],partials:[Partials.Channel,Partials.Message]});

const ticketType = 'prime_ticket';
const appType = 'prime_application';
const suggestionType = 'prime_suggestion';

client.once(Events.ClientReady, c=>console.log(`PRIME BOT online: ${c.user.tag}`));

client.on(Events.GuildMemberAdd, async m=>{
 const s=ensureSettings(m.guild.id); if(!s.welcome_channel) return;
 const ch=await m.guild.channels.fetch(s.welcome_channel).catch(()=>null);
 if(ch) ch.send({embeds:[new EmbedBuilder().setColor(0xC9A44C).setDescription(fill(s.welcome_text,m,m.guild)).setThumbnail(m.user.displayAvatarURL()).setTimestamp()]}).catch(()=>{});
});
client.on(Events.GuildMemberRemove, async m=>{
 const s=ensureSettings(m.guild.id); if(!s.goodbye_channel) return;
 const ch=await m.guild.channels.fetch(s.goodbye_channel).catch(()=>null);
 if(ch) ch.send({embeds:[new EmbedBuilder().setColor(0x777777).setDescription(fill(s.goodbye_text,m,m.guild)).setTimestamp()]}).catch(()=>{});
});

async function createTicket(i, type='عام') {
 const s=ensureSettings(i.guildId);
 const existing=db.prepare("SELECT * FROM tickets WHERE guild_id=? AND owner_id=? AND status='open'").get(i.guildId,i.user.id);
 if(existing) return safeReply(i,{content:`لديك تذكرة مفتوحة بالفعل: <#${existing.channel_id}>`,ephemeral:true});
 const channel=await i.guild.channels.create({name:`ticket-${i.user.username}`.toLowerCase().replace(/[^a-z0-9-]/g,'').slice(0,70)||'ticket-member',
  type:ChannelType.GuildText, parent:s.ticket_category||undefined,
  permissionOverwrites:[{id:i.guild.roles.everyone.id,deny:[PermissionFlagsBits.ViewChannel]},{id:i.user.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory]},...(s.ticket_staff_role?[{id:s.ticket_staff_role,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory]}]:[])]});
 const info=db.prepare('INSERT INTO tickets(guild_id,channel_id,owner_id,type) VALUES(?,?,?,?)').run(i.guildId,channel.id,i.user.id,type);
 const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('prime_claim').setLabel('استلام').setStyle(ButtonStyle.Primary),new ButtonBuilder().setCustomId('prime_close').setLabel('إغلاق').setStyle(ButtonStyle.Danger),new ButtonBuilder().setCustomId('prime_add').setLabel('إضافة عضو').setStyle(ButtonStyle.Secondary));
 await channel.send({content:`<@${i.user.id}> ${s.ticket_staff_role?`<@&${s.ticket_staff_role}>`:''}`,embeds:[new EmbedBuilder().setColor(0xC9A44C).setTitle(`تذكرة ${type}`).setDescription('اكتب تفاصيل طلبك وسيتم خدمتك قريبًا.').setFooter({text:`Ticket #${info.lastInsertRowid}`})],components:[row]});
 await sendLog(client,i.guildId,i.user.id,'فتح تذكرة',`#${channel.name}`);
 return safeReply(i,{content:`تم فتح تذكرتك: ${channel}`,ephemeral:true});
}
function normalizeQuestions(raw) {
 const arr = JSON.parse(raw || '[]');
 return arr.map((q, idx) => typeof q === 'string'
  ? { label:q, type:'paragraph', required:true, options:[] }
  : { label:q.label || q.question || `السؤال ${idx+1}`, type:q.type || 'paragraph', required:q.required !== false, options:Array.isArray(q.options)?q.options:[] });
}
async function showApplicationPage(interaction, draft, form) {
 const qs=normalizeQuestions(form.questions);
 const pageSize=5, start=draft.page*pageSize, pageQs=qs.slice(start,start+pageSize);
 const modal=new ModalBuilder().setCustomId(`prime_app_submit:${form.id}:${draft.page}:${draft.id}`).setTitle(`تقديم ${form.name} (${draft.page+1})`.slice(0,45));
 for(let n=0;n<pageQs.length;n++){
  const q=pageQs[n], globalIndex=start+n;
  let label=q.label;
  if(q.type==='choice' && q.options.length) label += ` (${q.options.join('/')})`;
  if(q.type==='yesno') label += ' (نعم أو لا)';
  const style=q.type==='paragraph'?TextInputStyle.Paragraph:TextInputStyle.Short;
  modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder()
   .setCustomId(`q${globalIndex}`).setLabel(label.slice(0,45)).setStyle(style)
   .setRequired(q.required).setMaxLength(q.type==='paragraph'?1000:200)));
 }
 await interaction.showModal(modal);
}
async function postApplicationForReview(guild, applicationId, form, applicant, answers) {
 const s=ensureSettings(guild.id);
 const ch=s.application_channel?await guild.channels.fetch(s.application_channel).catch(()=>null):null;
 if(!ch) return false;
 const row=new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId(`prime_app_review:${applicationId}:accepted`).setLabel('قبول').setStyle(ButtonStyle.Success),
  new ButtonBuilder().setCustomId(`prime_app_review:${applicationId}:rejected`).setLabel('رفض').setStyle(ButtonStyle.Danger),
  new ButtonBuilder().setCustomId(`prime_app_review:${applicationId}:more_info`).setLabel('طلب معلومات').setStyle(ButtonStyle.Secondary),
  new ButtonBuilder().setCustomId(`prime_app_review:${applicationId}:interview`).setLabel('تحديد مقابلة').setStyle(ButtonStyle.Primary)
 );
 const embed=new EmbedBuilder().setColor(0xC9A44C).setTitle(`تقديم #${applicationId} — ${form.name}`)
  .setDescription(`**المتقدم:** <@${applicant}>\n**الحالة:** قيد المراجعة\n\n${answers.map((a,n)=>`**${n+1}. ${a.question}**\n${a.answer || '—'}`).join('\n\n')}`.slice(0,4000))
  .setFooter({text:`Application ID: ${applicationId}`}).setTimestamp();
 await ch.send({embeds:[embed],components:[row]});
 return true;
}
client.on(Events.InteractionCreate,async i=>{
 try {
  if(i.isChatInputCommand() && i.commandName==='prime') {
   const sub=i.options.getSubcommand();
   if(sub==='إعدادات') {
    if(!isAdmin(i)) return safeReply(i,{content:'تحتاج صلاحية إدارة السيرفر.',ephemeral:true});
    const key=i.options.getString('الخيار'), value=i.options.getString('القيمة');
    ensureSettings(i.guildId);
    db.prepare(`UPDATE settings SET ${key}=? WHERE guild_id=?`).run(value,i.guildId);
    await sendLog(client,i.guildId,i.user.id,'تعديل إعدادات',`${key} = ${value}`);
    return safeReply(i,{content:'تم حفظ الإعداد.',ephemeral:true});
   }
   if(sub==='تذكرة-بانل') {
    if(!isAdmin(i)) return safeReply(i,{content:'تحتاج صلاحية إدارة السيرفر.',ephemeral:true});
    const e=new EmbedBuilder().setColor(0xC9A44C).setTitle(i.options.getString('العنوان')).setDescription(i.options.getString('الوصف'));
    const r=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('prime_ticket_open').setLabel('فتح تذكرة').setEmoji('🎫').setStyle(ButtonStyle.Primary));
    await i.channel.send({embeds:[e],components:[r]}); return safeReply(i,{content:'تم نشر لوحة التذاكر.',ephemeral:true});
   }
   if(sub==='تقديم-بانل') {
    if(!isAdmin(i)) return safeReply(i,{content:'تحتاج صلاحية إدارة السيرفر.',ephemeral:true});
    const name=i.options.getString('اسم-النموذج');
    const r=db.prepare('INSERT INTO forms(guild_id,name,questions) VALUES(?,?,?)').run(i.guildId,name,JSON.stringify([{label:'ما سبب تقديمك؟',type:'paragraph',required:true},{label:'حدثنا عن خبرتك',type:'paragraph',required:true},{label:'لماذا ترغب بالانضمام؟',type:'paragraph',required:true}]));
    const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`prime_apply:${r.lastInsertRowid}`).setLabel(`تقديم ${name}`).setStyle(ButtonStyle.Success));
    await i.channel.send({embeds:[new EmbedBuilder().setColor(0xC9A44C).setTitle(`التقديم: ${name}`).setDescription('اضغط الزر واملأ الأسئلة.')],components:[row]});
    return safeReply(i,{content:'تم إنشاء النموذج ونشر اللوحة.',ephemeral:true});
   }
   if(sub==='نموذج-إضافة') {
    if(!isAdmin(i)) return safeReply(i,{content:'تحتاج صلاحية إدارة السيرفر.',ephemeral:true});
    const f=db.prepare('SELECT * FROM forms WHERE guild_id=? AND name=? AND active=1').get(i.guildId,i.options.getString('النموذج'));
    if(!f) return safeReply(i,{content:'لم أجد النموذج.',ephemeral:true});
    const qs=normalizeQuestions(f.questions);
    const type=i.options.getString('النوع')||'paragraph';
    const rawOptions=i.options.getString('الخيارات')||'';
    const options=rawOptions.split('|').map(x=>x.trim()).filter(Boolean).slice(0,10);
    if(type==='choice' && options.length<2) return safeReply(i,{content:'نوع الاختيار من متعدد يحتاج خيارين على الأقل، افصل بينها بعلامة |.',ephemeral:true});
    qs.push({label:i.options.getString('السؤال'),type,options,required:i.options.getBoolean('إجباري')!==false});
    db.prepare('UPDATE forms SET questions=? WHERE id=?').run(JSON.stringify(qs),f.id);
    return safeReply(i,{content:`تمت إضافة السؤال رقم ${qs.length} بنوع ${type}.`,ephemeral:true});
   }
   if(sub==='تقديم-إعدادات') {
    if(!isAdmin(i)) return safeReply(i,{content:'تحتاج صلاحية إدارة السيرفر.',ephemeral:true});
    const form=db.prepare('SELECT * FROM forms WHERE guild_id=? AND name=? AND active=1').get(i.guildId,i.options.getString('النموذج'));
    if(!form) return safeReply(i,{content:'لم أجد النموذج.',ephemeral:true});
    const cooldown=i.options.getInteger('الانتظار-بالساعات');
    const maxPending=i.options.getInteger('الطلبات-المفتوحة');
    db.prepare('UPDATE forms SET cooldown_hours=?, max_pending=? WHERE id=?').run(cooldown??form.cooldown_hours,maxPending??form.max_pending,form.id);
    return safeReply(i,{content:`تم تحديث إعدادات نموذج **${form.name}**.\nمدة الانتظار: ${cooldown??form.cooldown_hours} ساعة\nالطلبات المفتوحة: ${maxPending??form.max_pending}`,ephemeral:true});
   }
   if(sub==='التقديمات') {
    if(!isStaff(i)) return safeReply(i,{content:'ليس لديك صلاحية.',ephemeral:true});
    const total=db.prepare('SELECT COUNT(*) c FROM applications WHERE guild_id=?').get(i.guildId).c;
    const pending=db.prepare("SELECT COUNT(*) c FROM applications WHERE guild_id=? AND status='pending'").get(i.guildId).c;
    const accepted=db.prepare("SELECT COUNT(*) c FROM applications WHERE guild_id=? AND status='accepted'").get(i.guildId).c;
    const rejected=db.prepare("SELECT COUNT(*) c FROM applications WHERE guild_id=? AND status='rejected'").get(i.guildId).c;
    return safeReply(i,{embeds:[new EmbedBuilder().setColor(0xC9A44C).setTitle('إحصائيات التقديمات').addFields(
     {name:'الإجمالي',value:String(total),inline:true},{name:'قيد المراجعة',value:String(pending),inline:true},
     {name:'مقبول',value:String(accepted),inline:true},{name:'مرفوض',value:String(rejected),inline:true})],ephemeral:true});
   }
   if(sub==='تقديمات-تصدير') {
    if(!isStaff(i)) return safeReply(i,{content:'ليس لديك صلاحية.',ephemeral:true});
    const rows=db.prepare('SELECT id,user_id,form_name,status,reviewer_id,review_note,created_at FROM applications WHERE guild_id=? ORDER BY id DESC').all(i.guildId);
    const csv=['id,user_id,form_name,status,reviewer_id,review_note,created_at',...rows.map(r=>[r.id,r.user_id,`"${String(r.form_name).replaceAll('"','""')}"`,r.status,r.reviewer_id||'',`"${String(r.review_note||'').replaceAll('"','""')}"`,r.created_at].join(','))].join('\n');
    return safeReply(i,{files:[new AttachmentBuilder(Buffer.from('\\ufeff'+csv,'utf8'),{name:'prime-applications.csv'})],ephemeral:true});
   }
   if(sub==='اقتراح-بانل') {
    if(!isAdmin(i)) return safeReply(i,{content:'تحتاج صلاحية إدارة السيرفر.',ephemeral:true});
    const r=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('prime_suggest_open').setLabel('إرسال اقتراح').setEmoji('💡').setStyle(ButtonStyle.Success));
    await i.channel.send({embeds:[new EmbedBuilder().setColor(0xC9A44C).setTitle('صندوق الاقتراحات').setDescription('شاركنا أفكارك لتطوير السيرفر.')],components:[r]});
    return safeReply(i,{content:'تم نشر لوحة الاقتراحات.',ephemeral:true});
   }
   if(sub==='قانون-إضافة') {
    if(!isAdmin(i)) return safeReply(i,{content:'تحتاج صلاحية إدارة السيرفر.',ephemeral:true});
    const pos=db.prepare('SELECT COALESCE(MAX(position),0)+1 p FROM rules WHERE guild_id=?').get(i.guildId).p;
    db.prepare('INSERT INTO rules(guild_id,position,body) VALUES(?,?,?)').run(i.guildId,pos,i.options.getString('النص'));
    return safeReply(i,{content:'تمت إضافة القانون.',ephemeral:true});
   }
   if(sub==='قوانين-نشر') {
    if(!isAdmin(i)) return safeReply(i,{content:'تحتاج صلاحية إدارة السيرفر.',ephemeral:true});
    const s=ensureSettings(i.guildId), ch=await i.guild.channels.fetch(s.rules_channel||i.channelId).catch(()=>null);
    const rules=db.prepare('SELECT * FROM rules WHERE guild_id=? ORDER BY position').all(i.guildId);
    if(!rules.length) return safeReply(i,{content:'لا توجد قوانين مضافة.',ephemeral:true});
    const embed=new EmbedBuilder().setColor(0xC9A44C).setTitle('قوانين السيرفر').setDescription(rules.map(x=>`**${x.position}.** ${x.body}`).join('\n\n').slice(0,4000));
    const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('prime_rules_accept').setLabel('أوافق على القوانين').setStyle(ButtonStyle.Success));
    await ch.send({embeds:[embed],components:[row]}); return safeReply(i,{content:'تم نشر القوانين.',ephemeral:true});
   }
   if(sub==='ترحيب-إعداد') { const s=ensureSettings(i.guildId); return safeReply(i,{content:`روم الترحيب: ${s.welcome_channel||'غير محدد'}\nالنص: ${s.welcome_text}\nروم المغادرة: ${s.goodbye_channel||'غير محدد'}`,ephemeral:true}); }
   if(sub==='نقاط') {
    if(!isStaff(i)) return safeReply(i,{content:'ليس لديك صلاحية.',ephemeral:true});
    const u=i.options.getUser('العضو'), n=i.options.getInteger('العدد'), reason=i.options.getString('السبب');
    db.prepare('INSERT INTO staff_points(guild_id,user_id,amount,reason,actor_id) VALUES(?,?,?,?,?)').run(i.guildId,u.id,n,reason,i.user.id);
    await sendLog(client,i.guildId,i.user.id,'تعديل نقاط',`${u.tag}: ${n} — ${reason}`);
    return safeReply(i,{content:`تم تسجيل ${n} نقطة لـ ${u}.`,ephemeral:true});
   }
   if(sub==='مخالفة') {
    if(!isStaff(i)) return safeReply(i,{content:'ليس لديك صلاحية.',ephemeral:true});
    const u=i.options.getUser('العضو'), reason=i.options.getString('السبب'), deduct=i.options.getInteger('خصم')||0;
    db.prepare('INSERT INTO violations(guild_id,user_id,reason,points_deducted,actor_id) VALUES(?,?,?,?,?)').run(i.guildId,u.id,reason,deduct,i.user.id);
    if(deduct) db.prepare('INSERT INTO staff_points(guild_id,user_id,amount,reason,actor_id) VALUES(?,?,?,?,?)').run(i.guildId,u.id,-Math.abs(deduct),`مخالفة: ${reason}`,i.user.id);
    await sendLog(client,i.guildId,i.user.id,'مخالفة',`${u.tag}: ${reason}`);
    return safeReply(i,{content:'تم تسجيل المخالفة.',ephemeral:true});
   }
   if(sub==='إجازة') {
    const r=db.prepare('INSERT INTO leave_requests(guild_id,user_id,start_date,end_date,reason) VALUES(?,?,?,?,?)').run(i.guildId,i.user.id,i.options.getString('من'),i.options.getString('إلى'),i.options.getString('السبب'));
    const s=ensureSettings(i.guildId);
    const ch=s.log_channel?await i.guild.channels.fetch(s.log_channel).catch(()=>null):null;
    if(ch) await ch.send(`طلب إجازة #${r.lastInsertRowid} من ${i.user} من ${i.options.getString('من')} إلى ${i.options.getString('إلى')}\nالسبب: ${i.options.getString('السبب')}`);
    return safeReply(i,{content:`تم إرسال طلب الإجازة رقم ${r.lastInsertRowid}.`,ephemeral:true});
   }
   if(sub==='إجازة-مراجعة') {
    if(!isStaff(i)) return safeReply(i,{content:'ليس لديك صلاحية.',ephemeral:true});
    const id=i.options.getInteger('رقم'), status=i.options.getString('القرار');
    const r=db.prepare('UPDATE leave_requests SET status=?,reviewer_id=? WHERE id=? AND guild_id=? AND status="pending"').run(status,i.user.id,id,i.guildId);
    if(!r.changes) return safeReply(i,{content:'الطلب غير موجود أو تمت مراجعته.',ephemeral:true});
    const req=db.prepare('SELECT * FROM leave_requests WHERE id=?').get(id);
    const u=await client.users.fetch(req.user_id).catch(()=>null); if(u) u.send(`تم ${status==='approved'?'قبول':'رفض'} طلب إجازتك رقم ${id}.`).catch(()=>{});
    return safeReply(i,{content:'تم تحديث حالة الطلب.',ephemeral:true});
   }
   if(sub==='حضور') {
    const action=i.options.getString('الحركة');
    if(action==='in') {
     const active=db.prepare('SELECT id FROM attendance WHERE guild_id=? AND user_id=? AND check_out IS NULL').get(i.guildId,i.user.id);
     if(active) return safeReply(i,{content:'أنت مسجل دخول بالفعل.',ephemeral:true});
     db.prepare('INSERT INTO attendance(guild_id,user_id,check_in) VALUES(?,?,?)').run(i.guildId,i.user.id,new Date().toISOString());
     return safeReply(i,{content:'تم تسجيل دخولك.',ephemeral:true});
    }
    const active=db.prepare('SELECT * FROM attendance WHERE guild_id=? AND user_id=? AND check_out IS NULL').get(i.guildId,i.user.id);
    if(!active) return safeReply(i,{content:'لا يوجد تسجيل دخول مفتوح.',ephemeral:true});
    const now=new Date(), secs=Math.floor((now-new Date(active.check_in))/1000);
    db.prepare('UPDATE attendance SET check_out=?,duration_seconds=? WHERE id=?').run(now.toISOString(),secs,active.id);
    return safeReply(i,{content:`تم تسجيل خروجك. المدة: ${Math.floor(secs/60)} دقيقة.`,ephemeral:true});
   }
   if(sub==='إحصائيات') {
    const tickets=db.prepare('SELECT COUNT(*) c FROM tickets WHERE guild_id=?').get(i.guildId).c;
    const apps=db.prepare('SELECT COUNT(*) c FROM applications WHERE guild_id=?').get(i.guildId).c;
    const sugg=db.prepare('SELECT COUNT(*) c FROM suggestions WHERE guild_id=?').get(i.guildId).c;
    const pts=db.prepare('SELECT COALESCE(SUM(amount),0) n FROM staff_points WHERE guild_id=?').get(i.guildId).n;
    return safeReply(i,{embeds:[new EmbedBuilder().setColor(0xC9A44C).setTitle('إحصائيات PRIME').addFields({name:'التذاكر',value:String(tickets),inline:true},{name:'التقديمات',value:String(apps),inline:true},{name:'الاقتراحات',value:String(sugg),inline:true},{name:'مجموع النقاط المسجلة',value:String(pts),inline:true})],ephemeral:true});
   }
   if(sub==='طلباتي') {
    const rows=db.prepare('SELECT id,start_date,end_date,status FROM leave_requests WHERE guild_id=? AND user_id=? ORDER BY id DESC LIMIT 10').all(i.guildId,i.user.id);
    return safeReply(i,{content:rows.length?rows.map(x=>`#${x.id} | ${x.start_date} → ${x.end_date} | ${x.status}`).join('\n'):'لا توجد طلبات إجازة.',ephemeral:true});
   }
  }
  if(i.isButton()) {
   if(i.customId==='prime_ticket_open') return createTicket(i);
   if(i.customId==='prime_claim') {
    const t=db.prepare("SELECT * FROM tickets WHERE channel_id=? AND status='open'").get(i.channelId);
    if(!t) return safeReply(i,{content:'هذه التذكرة غير مسجلة أو مغلقة.',ephemeral:true});
    if(!isStaff(i)) return safeReply(i,{content:'الاستلام للطاقم فقط.',ephemeral:true});
    db.prepare('UPDATE tickets SET claimed_by=? WHERE id=?').run(i.user.id,t.id);
    await sendLog(client,i.guildId,i.user.id,'استلام تذكرة',`#${t.id}`);
    return safeReply(i,{content:`تم استلام التذكرة بواسطة ${i.user}.`,ephemeral:false});
   }
   if(i.customId==='prime_close') {
    const t=db.prepare("SELECT * FROM tickets WHERE channel_id=? AND status='open'").get(i.channelId);
    if(!t) return safeReply(i,{content:'التذكرة مغلقة بالفعل.',ephemeral:true});
    if(i.user.id!==t.owner_id && !isStaff(i)) return safeReply(i,{content:'لا تملك صلاحية إغلاق هذه التذكرة.',ephemeral:true});
    db.prepare("UPDATE tickets SET status='closed',closed_at=CURRENT_TIMESTAMP WHERE id=?").run(t.id);
    const transcript=(await i.channel.messages.fetch({limit:100})).reverse().map(m=>`${m.createdAt.toISOString()} ${m.author.tag}: ${m.content}`).join('\n').slice(0,1800);
    const s=ensureSettings(i.guildId), logCh=s.log_channel?await i.guild.channels.fetch(s.log_channel).catch(()=>null):null;
    if(logCh) await logCh.send({embeds:[new EmbedBuilder().setColor(0xC9A44C).setTitle(`إغلاق التذكرة #${t.id}`).setDescription(`صاحب التذكرة: <@${t.owner_id}>\n${transcript||'لا توجد رسائل نصية'}`)]}).catch(()=>{});
    const row=new ActionRowBuilder().addComponents([1,2,3,4,5].map(n=>new ButtonBuilder().setCustomId(`prime_rate:${t.id}:${n}`).setLabel('★'.repeat(n)).setStyle(ButtonStyle.Secondary)));
    const owner=await client.users.fetch(t.owner_id).catch(()=>null);
    if(owner) await owner.send({content:'كيف كانت تجربتك في التذكرة؟ قيّم الخدمة من 1 إلى 5:',components:[row]}).catch(()=>{});
    await sendLog(client,i.guildId,i.user.id,'إغلاق تذكرة',`#${t.id}`);
    await i.channel.permissionOverwrites.edit(t.owner_id,{SendMessages:false}).catch(()=>{});
    return safeReply(i,{content:'تم إغلاق التذكرة وإرسال طلب التقييم للعضو.',ephemeral:true});
   }
   if(i.customId==='prime_add') {
    if(!isStaff(i)) return safeReply(i,{content:'للطاقم فقط.',ephemeral:true});
    const modal=new ModalBuilder().setCustomId('prime_add_member').setTitle('إضافة عضو');
    modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('member_id').setLabel('ID العضو').setStyle(TextInputStyle.Short).setRequired(true)));
    return i.showModal(modal);
   }
   if(i.customId.startsWith('prime_rate:')) {
    const [,id,n]=i.customId.split(':'); const t=db.prepare('SELECT * FROM tickets WHERE id=?').get(Number(id));
    if(!t || t.owner_id!==i.user.id) return safeReply(i,{content:'هذا التقييم غير مخصص لك.',ephemeral:true});
    const r=db.prepare('INSERT OR IGNORE INTO ticket_ratings(guild_id,ticket_id,user_id,staff_id,rating) VALUES(?,?,?,?,?)').run(t.guild_id,t.id,i.user.id,t.claimed_by,Number(n));
    if(!r.changes) return safeReply(i,{content:'سبق أن قيّمت هذه التذكرة.',ephemeral:true});
    const s=ensureSettings(t.guild_id), ch=s.rating_channel?await client.channels.fetch(s.rating_channel).catch(()=>null):null;
    if(ch) await ch.send(`تقييم جديد للتذكرة #${t.id}: ${'⭐'.repeat(Number(n))} — العضو <@${i.user.id}> — الموظف ${t.claimed_by?`<@${t.claimed_by}>`:'غير مستلم'}`);
    return safeReply(i,{content:'شكرًا لك، تم تسجيل تقييمك.',ephemeral:true});
   }
   if(i.customId==='prime_suggest_open') {
    const modal=new ModalBuilder().setCustomId('prime_suggest_submit').setTitle('إرسال اقتراح');
    modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('title').setLabel('عنوان الاقتراح').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(100)),new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('details').setLabel('تفاصيل الاقتراح').setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(1500)));
    return i.showModal(modal);
   }
   if(i.customId==='prime_rules_accept') {
    db.prepare('INSERT OR IGNORE INTO rule_acceptances(guild_id,user_id) VALUES(?,?)').run(i.guildId,i.user.id);
    const s=ensureSettings(i.guildId); if(s.rules_role) await i.member.roles.add(s.rules_role).catch(()=>{});
    return safeReply(i,{content:'تم تسجيل موافقتك على القوانين.',ephemeral:true});
   }
   if(i.customId.startsWith('prime_apply:')) {
    const id=Number(i.customId.split(':')[1]), form=db.prepare('SELECT * FROM forms WHERE id=? AND guild_id=? AND active=1').get(id,i.guildId);
    if(!form) return safeReply(i,{content:'النموذج غير متاح.',ephemeral:true});
    const pending=db.prepare("SELECT COUNT(*) c FROM applications WHERE guild_id=? AND user_id=? AND form_name=? AND status IN ('pending','needs_info','interview')").get(i.guildId,i.user.id,form.name).c;
    if(pending >= (form.max_pending||1)) return safeReply(i,{content:'لديك تقديم مفتوح لهذا النموذج بالفعل.',ephemeral:true});
    if((form.cooldown_hours||0)>0) {
     const recent=db.prepare("SELECT id FROM applications WHERE guild_id=? AND user_id=? AND form_name=? AND created_at >= datetime('now', ?) ORDER BY id DESC LIMIT 1").get(i.guildId,i.user.id,form.name,`-${form.cooldown_hours} hours`);
     if(recent) return safeReply(i,{content:`لا يمكنك إعادة التقديم الآن. مدة الانتظار ${form.cooldown_hours} ساعة.`,ephemeral:true});
    }
    const qs=normalizeQuestions(form.questions);
    if(!qs.length) return safeReply(i,{content:'النموذج لا يحتوي على أسئلة. أضف أسئلة أولًا.',ephemeral:true});
    const draftId=require('node:crypto').randomUUID();
    db.prepare('INSERT INTO application_drafts(id,guild_id,form_id,user_id,page,answers) VALUES(?,?,?,?,0,?)').run(draftId,i.guildId,form.id,i.user.id,'[]');
    const draft=db.prepare('SELECT * FROM application_drafts WHERE id=?').get(draftId);
    return showApplicationPage(i,draft,form);
   }
   if(i.customId.startsWith('prime_app_review:')) {
    if(!isStaff(i)) return safeReply(i,{content:'للطاقم فقط.',ephemeral:true});
    const [,id,action]=i.customId.split(':');
    if(!isStaff(i)) return safeReply(i,{content:'مراجعة التقديمات للطاقم المخول فقط.',ephemeral:true});
    const a=db.prepare('SELECT * FROM applications WHERE id=? AND guild_id=?').get(Number(id),i.guildId);
    if(!a) return safeReply(i,{content:'الطلب غير موجود.',ephemeral:true});
    if(action==='rejected' || action==='more_info' || action==='interview') {
     const modal=new ModalBuilder().setCustomId(`prime_app_review_note:${a.id}:${action}`).setTitle(action==='rejected'?'سبب الرفض':action==='more_info'?'المعلومات المطلوبة':'تفاصيل المقابلة');
     modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('note').setLabel(action==='rejected'?'اكتب سبب الرفض':action==='more_info'?'ما المعلومات المطلوبة؟':'موعد وتفاصيل المقابلة').setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(1000)));
     return i.showModal(modal);
    }
    db.prepare('UPDATE applications SET status=?,reviewer_id=?,review_note=? WHERE id=?').run('accepted',i.user.id,'',a.id);
    db.prepare('INSERT INTO application_reviews(application_id,guild_id,reviewer_id,action,note) VALUES(?,?,?,?,?)').run(a.id,i.guildId,i.user.id,'accepted','');
    const u=await client.users.fetch(a.user_id).catch(()=>null);
    if(u) u.send(`تهانينا! تم قبول تقديمك **${a.form_name}** في السيرفر.`).catch(()=>{});
    await sendLog(client,i.guildId,i.user.id,'قبول تقديم',`#${a.id} — ${a.form_name}`);
    return safeReply(i,{content:'تم قبول التقديم وإشعار صاحبه.',ephemeral:true});
   }
   if(i.customId.startsWith('prime_vote:')) {
    const [,id,dir]=i.customId.split(':'); const s=db.prepare('SELECT * FROM suggestions WHERE id=?').get(Number(id));
    if(!s) return safeReply(i,{content:'الاقتراح غير موجود.',ephemeral:true});
    let up=JSON.parse(s.upvotes), down=JSON.parse(s.downvotes);
    up=up.filter(x=>x!==i.user.id); down=down.filter(x=>x!==i.user.id);
    (dir==='up'?up:down).push(i.user.id);
    db.prepare('UPDATE suggestions SET upvotes=?,downvotes=? WHERE id=?').run(JSON.stringify(up),JSON.stringify(down),s.id);
    return safeReply(i,{content:`تم تسجيل تصويتك. 👍 ${up.length} | 👎 ${down.length}`,ephemeral:true});
   }
  }
  if(i.isModalSubmit()) {
   if(i.customId==='prime_add_member') {
    const id=i.fields.getTextInputValue('member_id');
    const member=await i.guild.members.fetch(id).catch(()=>null);
    if(!member) return safeReply(i,{content:'لم أجد العضو.',ephemeral:true});
    await i.channel.permissionOverwrites.edit(member.id,{ViewChannel:true,SendMessages:true,ReadMessageHistory:true});
    return safeReply(i,{content:`تمت إضافة ${member} للتذكرة.`,ephemeral:true});
   }
   if(i.customId==='prime_suggest_submit') {
    const title=i.fields.getTextInputValue('title'), details=i.fields.getTextInputValue('details');
    const s=ensureSettings(i.guildId), channel=await i.guild.channels.fetch(s.suggestion_channel||i.channelId).catch(()=>null);
    const id=db.prepare('INSERT INTO suggestions(guild_id,user_id,title,details) VALUES(?,?,?,?)').run(i.guildId,i.user.id,title,details).lastInsertRowid;
    const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`prime_vote:${id}:up`).setLabel('👍 0').setStyle(ButtonStyle.Success),new ButtonBuilder().setCustomId(`prime_vote:${id}:down`).setLabel('👎 0').setStyle(ButtonStyle.Danger));
    const msg=await channel.send({embeds:[new EmbedBuilder().setColor(0xC9A44C).setTitle(title).setDescription(`${details}\n\nمقدم الاقتراح: ${i.user}`)],components:[row]});
    db.prepare('UPDATE suggestions SET message_id=? WHERE id=?').run(msg.id,id);
    return safeReply(i,{content:'تم إرسال اقتراحك.',ephemeral:true});
   }
   if(i.customId.startsWith('prime_app_submit:')) {
    const [,formId,pageText,draftId]=i.customId.split(':');
    const form=db.prepare('SELECT * FROM forms WHERE id=? AND guild_id=? AND active=1').get(Number(formId),i.guildId);
    const draft=db.prepare('SELECT * FROM application_drafts WHERE id=? AND user_id=? AND guild_id=?').get(draftId,i.user.id,i.guildId);
    if(!form || !draft) return safeReply(i,{content:'انتهت جلسة التقديم. اضغط زر التقديم وابدأ من جديد.',ephemeral:true});
    const qs=normalizeQuestions(form.questions), page=Number(pageText), pageQs=qs.slice(page*5,page*5+5);
    const answers=JSON.parse(draft.answers||'[]');
    for(let n=0;n<pageQs.length;n++) {
     const q=pageQs[n], answer=i.fields.getTextInputValue(`q${page*5+n}`).trim();
     if(q.required && !answer) return safeReply(i,{content:`السؤال مطلوب: ${q.label}`,ephemeral:true});
     if(q.type==='choice' && q.options.length && answer && !q.options.some(x=>x.toLowerCase()===answer.toLowerCase()))
      return safeReply(i,{content:`إجابة السؤال "${q.label}" يجب أن تكون أحد الخيارات: ${q.options.join(' / ')}`,ephemeral:true});
     if(q.type==='yesno' && answer && !['نعم','لا','yes','no'].includes(answer.toLowerCase()))
      return safeReply(i,{content:`أجب عن "${q.label}" بنعم أو لا.`,ephemeral:true});
     answers.push({question:q.label,answer,type:q.type});
    }
    const nextPage=page+1;
    if(nextPage*5<qs.length) {
     db.prepare('UPDATE application_drafts SET page=?,answers=? WHERE id=?').run(nextPage,JSON.stringify(answers),draftId);
     const nextDraft={...draft,page:nextPage,answers:JSON.stringify(answers)};
     return showApplicationPage(i,nextDraft,form);
    }
    const appId=db.prepare('INSERT INTO applications(guild_id,user_id,form_name,answers) VALUES(?,?,?,?)').run(i.guildId,i.user.id,form.name,JSON.stringify(answers)).lastInsertRowid;
    db.prepare('DELETE FROM application_drafts WHERE id=?').run(draftId);
    const posted=await postApplicationForReview(i.guild,appId,form,i.user.id,answers);
    await sendLog(client,i.guildId,i.user.id,'إرسال تقديم',`#${appId} — ${form.name}`);
    return safeReply(i,{content:posted?'تم استلام تقديمك وإرساله للمراجعة.':'تم حفظ تقديمك، لكن لم يتم ضبط روم مراجعة التقديمات بعد.',ephemeral:true});
   }
   if(i.customId.startsWith('prime_app_review_note:')) {
    const [,id,action]=i.customId.split(':');
    const a=db.prepare('SELECT * FROM applications WHERE id=? AND guild_id=?').get(Number(id),i.guildId);
    if(!a || !isStaff(i)) return safeReply(i,{content:'لا يمكن تنفيذ المراجعة.',ephemeral:true});
    const note=i.fields.getTextInputValue('note').trim();
    const status=action==='rejected'?'rejected':action==='more_info'?'needs_info':'interview';
    db.prepare('UPDATE applications SET status=?,reviewer_id=?,review_note=? WHERE id=?').run(status,i.user.id,note,a.id);
    db.prepare('INSERT INTO application_reviews(application_id,guild_id,reviewer_id,action,note) VALUES(?,?,?,?,?)').run(a.id,i.guildId,i.user.id,action,note);
    const u=await client.users.fetch(a.user_id).catch(()=>null);
    const message=action==='rejected'?`تم رفض تقديمك **${a.form_name}**. السبب: ${note}`:action==='more_info'?`نحتاج منك معلومات إضافية بخصوص تقديمك **${a.form_name}**: ${note}`:`تم طلب مقابلة بخصوص تقديمك **${a.form_name}**. التفاصيل: ${note}`;
    if(u) u.send(message).catch(()=>{});
    await sendLog(client,i.guildId,i.user.id,'مراجعة تقديم',`#${a.id} — ${status}: ${note}`);
    return safeReply(i,{content:'تم تحديث حالة التقديم وإشعار المتقدم.',ephemeral:true});
   }
  }
 } catch(e) {
  console.error(e);
  if(i.isRepliable()) await safeReply(i,{content:'حدث خطأ أثناء تنفيذ العملية. راجع سجل الاستضافة.',ephemeral:true}).catch(()=>{});
 }
});

if(!process.env.DISCORD_TOKEN || !process.env.CLIENT_ID) {
 console.error('يرجى ضبط DISCORD_TOKEN و CLIENT_ID في ملف .env'); process.exit(1);
}
client.login(process.env.DISCORD_TOKEN);
