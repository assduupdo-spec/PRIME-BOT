const fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..');
const targets=['index.js','deploy-commands.js','src/db.js','src/utils.js','src/commands.js','dashboard/server.js'];
let failed=false;
for(const f of targets){
 try{new Function(fs.readFileSync(path.join(root,f),'utf8'));console.log('OK',f)}
 catch(e){failed=true;console.error('FAIL',f,e.message)}
}
try{
 const {SlashCommandBuilder}=require('discord.js');
 const cmds=require('../src/commands');
 for(const c of cmds){const json=c.toJSON();if(!json.name||!json.description)throw new Error('Invalid command')}
 console.log(`OK ${cmds.length} slash command definition(s)`);
}catch(e){failed=true;console.error('Command check failed:',e.message)}
if(failed)process.exit(1);
console.log('فحص الملفات وتعريفات الأوامر انتهى بنجاح.');
