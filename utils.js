const { EmbedBuilder, PermissionsBitField } = require('discord.js');
const db = require('./db');

function ensureSettings(guildId) {
 db.prepare('INSERT OR IGNORE INTO settings(guild_id) VALUES(?)').run(guildId);
 return db.prepare('SELECT * FROM settings WHERE guild_id=?').get(guildId);
}
function log(guildId, actorId, action, details='') {
 db.prepare('INSERT INTO audit_logs(guild_id,actor_id,action,details) VALUES(?,?,?,?)').run(guildId, actorId || null, action, String(details));
 const s = ensureSettings(guildId);
 return s.log_channel;
}
async function sendLog(client, guildId, actorId, action, details='') {
 const channelId = log(guildId, actorId, action, details);
 if (!channelId) return;
 const ch = await client.channels.fetch(channelId).catch(()=>null);
 if (ch?.isTextBased()) await ch.send({embeds:[new EmbedBuilder().setColor(0xC9A44C).setTitle('سجل PRIME').setDescription(`**الإجراء:** ${action}\n**المنفذ:** ${actorId ? `<@${actorId}>` : 'النظام'}\n**التفاصيل:** ${details}`).setTimestamp()] }).catch(()=>{});
}
function isAdmin(i) {
 return i.memberPermissions?.has(PermissionsBitField.Flags.ManageGuild) || i.memberPermissions?.has(PermissionsBitField.Flags.Administrator);
}
function isStaff(i) {
 const s = ensureSettings(i.guildId);
 return isAdmin(i) || (s.ticket_staff_role && i.member?.roles?.cache?.has(s.ticket_staff_role)) ||
   (s.application_staff_role && i.member?.roles?.cache?.has(s.application_staff_role));
}
function fill(t, member, guild) {
 return String(t || '').replaceAll('{user}', `<@${member.id}>`).replaceAll('{username}', member.user.username)
 .replaceAll('{server}', guild.name).replaceAll('{count}', String(guild.memberCount));
}
async function safeReply(i, payload) {
 if (i.replied || i.deferred) return i.followUp(payload);
 return i.reply(payload);
}
module.exports = { db, ensureSettings, sendLog, isAdmin, isStaff, fill, safeReply };
