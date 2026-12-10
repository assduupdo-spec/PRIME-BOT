const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const commands = [
 new SlashCommandBuilder().setName('prime').setDescription('إدارة أنظمة PRIME BOT')
 .addSubcommand(s=>s.setName('إعدادات').setDescription('إعداد رومات الأنظمة والرتب')
  .addStringOption(o=>o.setName('الخيار').setDescription('الإعداد المطلوب').setRequired(true).addChoices(
   {name:'روم اللوق',value:'log_channel'},{name:'روم الترحيب',value:'welcome_channel'},{name:'نص الترحيب',value:'welcome_text'},
   {name:'روم المغادرة',value:'goodbye_channel'},{name:'نص المغادرة',value:'goodbye_text'},
   {name:'روم التقييمات',value:'rating_channel'},{name:'روم التذاكر',value:'ticket_category'},
   {name:'رتبة دعم التذاكر',value:'ticket_staff_role'},{name:'روم مراجعة التقديمات',value:'application_channel'},
   {name:'رتبة مراجعة التقديمات',value:'application_staff_role'},{name:'روم الاقتراحات',value:'suggestion_channel'},
   {name:'روم مراجعة الاقتراحات',value:'suggestion_review_channel'},{name:'روم القوانين',value:'rules_channel'},
   {name:'رتبة قبول القوانين',value:'rules_role'}))
  .addStringOption(o=>o.setName('القيمة').setDescription('ID الروم أو الرتبة أو النص').setRequired(true)))
 .addSubcommand(s=>s.setName('تذكرة-بانل').setDescription('إنشاء لوحة تذاكر').addStringOption(o=>o.setName('العنوان').setDescription('عنوان اللوحة').setRequired(true)).addStringOption(o=>o.setName('الوصف').setDescription('وصف اللوحة').setRequired(true)))
 .addSubcommand(s=>s.setName('تقديم-بانل').setDescription('إنشاء لوحة تقديمات').addStringOption(o=>o.setName('اسم-النموذج').setDescription('اسم النموذج').setRequired(true)))
 .addSubcommand(s=>s.setName('نموذج-إضافة').setDescription('إضافة سؤال إلى نموذج تقديم').addStringOption(o=>o.setName('النموذج').setDescription('اسم النموذج').setRequired(true)).addStringOption(o=>o.setName('السؤال').setDescription('السؤال').setRequired(true)).addStringOption(o=>o.setName('النوع').setDescription('نوع السؤال').setRequired(false).addChoices({name:'نص قصير',value:'short'},{name:'نص طويل',value:'paragraph'},{name:'اختيار من متعدد',value:'choice'},{name:'نعم أو لا',value:'yesno'})).addStringOption(o=>o.setName('الخيارات').setDescription('افصل الخيارات بعلامة |').setRequired(false)).addBooleanOption(o=>o.setName('إجباري').setDescription('هل السؤال إجباري؟').setRequired(false)))
 .addSubcommand(s=>s.setName('تقديم-إعدادات').setDescription('تحديد مدة الانتظار وعدد الطلبات المفتوحة').addStringOption(o=>o.setName('النموذج').setDescription('اسم النموذج').setRequired(true)).addIntegerOption(o=>o.setName('الانتظار-بالساعات').setDescription('مدة الانتظار بين التقديمات').setMinValue(0).setMaxValue(8760).setRequired(false)).addIntegerOption(o=>o.setName('الطلبات-المفتوحة').setDescription('الحد الأقصى للطلبات المفتوحة').setMinValue(1).setMaxValue(10).setRequired(false)))
 .addSubcommand(s=>s.setName('التقديمات').setDescription('عرض إحصائيات التقديمات'))
 .addSubcommand(s=>s.setName('تقديمات-تصدير').setDescription('تصدير سجل التقديمات CSV'))
 .addSubcommand(s=>s.setName('اقتراح-بانل').setDescription('إنشاء لوحة اقتراحات'))
 .addSubcommand(s=>s.setName('قانون-إضافة').setDescription('إضافة قانون').addStringOption(o=>o.setName('النص').setDescription('نص القانون').setRequired(true)))
 .addSubcommand(s=>s.setName('قوانين-نشر').setDescription('نشر القوانين'))
 .addSubcommand(s=>s.setName('ترحيب-إعداد').setDescription('إرسال إعدادات الترحيب الحالية'))
 .addSubcommand(s=>s.setName('نقاط').setDescription('إضافة أو خصم نقاط طاقم').addUserOption(o=>o.setName('العضو').setDescription('العضو').setRequired(true)).addIntegerOption(o=>o.setName('العدد').setDescription('عدد النقاط موجب أو سالب').setRequired(true)).addStringOption(o=>o.setName('السبب').setDescription('السبب').setRequired(true)))
 .addSubcommand(s=>s.setName('مخالفة').setDescription('تسجيل مخالفة').addUserOption(o=>o.setName('العضو').setDescription('العضو').setRequired(true)).addStringOption(o=>o.setName('السبب').setDescription('السبب').setRequired(true)).addIntegerOption(o=>o.setName('خصم').setDescription('نقاط تخصم').setRequired(false)))
 .addSubcommand(s=>s.setName('إجازة').setDescription('تقديم طلب إجازة').addStringOption(o=>o.setName('من').setDescription('YYYY-MM-DD').setRequired(true)).addStringOption(o=>o.setName('إلى').setDescription('YYYY-MM-DD').setRequired(true)).addStringOption(o=>o.setName('السبب').setDescription('السبب').setRequired(true)))
 .addSubcommand(s=>s.setName('إجازة-مراجعة').setDescription('قبول أو رفض طلب إجازة').addIntegerOption(o=>o.setName('رقم').setDescription('رقم الطلب').setRequired(true)).addStringOption(o=>o.setName('القرار').setDescription('القرار').setRequired(true).addChoices({name:'قبول',value:'approved'},{name:'رفض',value:'rejected'})))
 .addSubcommand(s=>s.setName('حضور').setDescription('تسجيل حضور').addStringOption(o=>o.setName('الحركة').setDescription('دخول أو خروج').setRequired(true).addChoices({name:'دخول',value:'in'},{name:'خروج',value:'out'})))
 .addSubcommand(s=>s.setName('إحصائيات').setDescription('عرض إحصائيات البوت'))
 .addSubcommand(s=>s.setName('طلباتي').setDescription('عرض طلباتك المفتوحة'))
 .setDMPermission(false)
];
module.exports = commands;
