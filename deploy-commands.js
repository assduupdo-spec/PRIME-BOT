require('dotenv').config();
const { REST, Routes } = require('discord.js');
const commands = require('./src/commands');
(async()=>{
 if(!process.env.DISCORD_TOKEN || !process.env.CLIENT_ID) throw new Error('DISCORD_TOKEN و CLIENT_ID مطلوبان');
 const rest=new REST({version:'10'}).setToken(process.env.DISCORD_TOKEN);
 const route=process.env.DEV_GUILD_ID?Routes.applicationGuildCommands(process.env.CLIENT_ID,process.env.DEV_GUILD_ID):Routes.applicationCommands(process.env.CLIENT_ID);
 await rest.put(route,{body:commands.map(c=>c.toJSON())});
 console.log(`تم تسجيل ${commands.length} أمر.`);
})().catch(e=>{console.error(e);process.exit(1)});
