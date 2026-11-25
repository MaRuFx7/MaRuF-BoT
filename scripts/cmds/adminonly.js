const fs = require("fs-extra");
const { config } = global.GoatBot;
const { client } = global;

module.exports = {
 config: {
 name: "adminonly",
 aliases: [],
 version: "1.5",
 author: "—͞𝐏ʀɪᴍᴇ́",
 countDown: 5,
 role: 2,
 description: { en: "adminonly toggle" },
 category: "owner",
 guide: { en: "{pn} [on/off/status]" }
 },

 onStart: async function ({ args, message }) {
 const isOn = config.adminOnly?.enable;

 if (!args[0] || args[0].toLowerCase() == "status") {
 return message.reply(`◈ 𝙰𝚍𝚖𝚒𝚗𝙾𝚗𝚕𝚢 𝚂𝚝𝚊𝚝𝚞𝚜: ${isOn? "𝙾𝙽 ✅" : "𝙾𝙵𝙵 ❌"}`);
 }

 let value;
 if (args[0] == "on") value = true;
 else if (args[0] == "off") value = false;
 else return message.reply("◈ 𝚄𝚜𝚊𝚐𝚎: adminonly on/off/status");

 config.adminOnly.enable = value;
 config.hideNotiMessage.adminOnly = true;
 fs.writeFileSync(client.dirConfig, JSON.stringify(config, null, 2));

 return message.reply(value? "◈ 𝙰𝚍𝚖𝚒𝚗𝙾𝚗𝚕𝚢 𝙾𝙽 ✅\n◈ 𝙾𝚗𝚕𝚢 𝚊𝚍𝚖𝚒𝚗 𝚌𝚊𝚗 𝚞𝚜𝚎 𝚋𝚘𝚝" : "◈ 𝙰𝚍𝚖𝚒𝚗𝙾𝚗𝚕𝚢 𝙾𝙵𝙵 ❌\n◈ 𝙰𝚕𝚕 𝚞𝚜𝚎𝚛𝚜 𝚌𝚊𝚗 𝚞𝚜𝚎 𝚋𝚘𝚝");
 }
};