module.exports = {
 config: {
 name: "prefix",
 version: "2.0",
 author: "—͞𝐏ʀɪᴍᴇ́",
 countDown: 3,
 role: 0,
 shortDescription: "Prefix info",
 category: "system",
 guide: "prefix\nprefix [new prefix]",
 },

 onChat: async function ({ event, message, threadsData }) {
 const body = (event.body || "").trim().toLowerCase();
 if (body!== "prefix" && body!== "pre") return;
 let p;
 try {
 const d = await threadsData.get(event.threadID);
 p = d?.data?.prefix || global.GoatBot.config.prefix;
 } catch { p = global.GoatBot.config.prefix; }
 const botName = global.GoatBot.config.nickNameBot || global.GoatBot.config.botName || "Bot";
 return message.reply(
`╔═════════════════╗
║ 🌟 𝐏𝐑𝐄𝐅𝐈𝐗 𝐈𝐍𝐅𝐎 🌟 ║
╠═════════════════╣
║ ⚙️ 𝐒𝐲𝐬𝐭𝐞𝐦 » ${global.GoatBot.config.prefix}
║ 💬 𝐆𝐫𝐨𝐮𝐩 » ${p}
║ 📚 𝐔𝐬𝐚𝐠𝐞 » ${p}help
║ 🤖 𝐁𝐨𝐭 » ${botName}
╚═════════════════╝`
 );
 },

 onStart: async function ({ api, event, args, threadsData, role }) {
 const { threadID, messageID } = event;
 const body = (event.body || "").trim();
 if (!body.startsWith(global.GoatBot.config.prefix) && args.length === 0) return;

 const botName = global.GoatBot.config.nickNameBot || global.GoatBot.config.botName || "Bot";

 if (args.length === 0) {
 let p;
 try {
 const d = await threadsData.get(threadID);
 p = d?.data?.prefix || global.GoatBot.config.prefix;
 } catch { p = global.GoatBot.config.prefix; }
 return api.sendMessage(
`╔═════════════════╗
║ 🌟 𝐏𝐑𝐄𝐅𝐈𝐗 𝐈𝐍𝐅𝐎 🌟 ║
╠═════════════════╣
║ ⚙️ 𝐒𝐲𝐬𝐭𝐞𝐦 » ${global.GoatBot.config.prefix}
║ 💬 𝐆𝐫𝐨𝐮𝐩 » ${p}
║ 📚 𝐔𝐬𝐚𝐠𝐞 » ${p}help
║ 🤖 𝐁𝐨𝐭 » ${botName}
╚═════════════════╝`,
 threadID, messageID
 );
 }

 if (role < 2) return api.sendMessage("❌ 👑 𝐎𝐧𝐥𝐲 𝐛𝐨𝐭 𝐚𝐝𝐦𝐢𝐧 𝐜𝐚𝐧 𝐜𝐡𝐚𝐧𝐠𝐞", threadID, messageID);

 const newPrefix = args[0];
 return api.sendMessage(
`╔═══════════════════╗
║ ⚠️ 🔄 𝐂𝐇𝐀𝐍𝐆𝐄 𝐏𝐑𝐄𝐅𝐈𝐗 🔄 ⚠️ ║
╠═══════════════════╣
║ 📌 𝐎𝐥𝐝 » ${global.GoatBot.config.prefix}
║ ✨ 𝐍𝐞𝐰 » ${newPrefix}
║ 🤖 𝐁𝐨𝐭 » ${botName}
║
║ 👉 𝐑𝐞𝐚𝐜𝐭 😍 𝐚𝐧𝐲 𝐞𝐦𝐨𝐣𝐢
║ 💖 𝐭𝐨 𝐜𝐨𝐧𝐟𝐢𝐫𝐦 💖
╚═══════════════════╝`,
 threadID,
 (err, info) => {
 global.GoatBot.onReaction.set(info.messageID, {
 commandName: "prefix",
 author: event.senderID,
 newPrefix,
 threadID
 });
 },
 messageID
 );
 },

 onReaction: async function ({ api, event, threadsData, Reaction }) {
 if (Reaction.author!== event.userID) return;
 const botName = global.GoatBot.config.nickNameBot || global.GoatBot.config.botName || "Bot";
 await threadsData.set(Reaction.threadID, Reaction.newPrefix, "data.prefix");
 return api.sendMessage(
`╔═════════════════╗
║ ✅ 🎉 𝐂𝐇𝐀𝐍𝐆𝐄𝐃 🎉 ✅ ║
╠═════════════════╣
║ 🚀 𝐍𝐞𝐰 𝐏𝐫𝐞𝐟𝐢𝐱 » ${Reaction.newPrefix}
║ 🤖 𝐁𝐨𝐭 » ${botName}
╚═════════════════╝`,
 Reaction.threadID
 );
 }
};