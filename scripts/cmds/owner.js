module.exports = {
 config: {
 name: "owner",
 version: "1.0.0",
 author: "MaRuF",
 role: 0,
 category: "info",
 shortDescription: "Show owner info",
 longDescription: "Owner info with image",
 guide: { en: "{p}owner" }
 },

 onStart: async function ({ api, event }) {
 const axios = require("axios");
 const fs = require("fs-extra");
 const path = require("path");

 const photo = "https://i.ibb.co.com/C5jq0K4g/20261126-211440.jpg";

 const msg =
`┏━━━ 👑 𝗢𝗪𝗡𝗘𝗥 ━━━━┓
┃
┣ 👤 𝗡𝗮𝗺𝗲 : 𝗠𝗼𝗵𝗮𝗺𝗺𝗮𝗱 𝗠𝗮𝗿𝘂𝗳
┣ 🧸 𝗡𝗶𝗰𝗸 : 𝗠𝗮𝗿𝘂𝗳
┣ 🎂 𝗔𝗴𝗲 : 𝟭𝟲
┣ 💼 𝗣𝗿𝗼𝗳𝗲𝘀𝘀𝗶𝗼𝗻 : 𝗦𝘁𝘂𝗱𝗲𝗻𝘁
┣ 📚 𝗦𝘁𝘂𝗱𝘆 : 𝗦𝗲𝗰𝗿𝗲𝘁
┣ 💘 𝗥𝗲𝗹𝗮𝘁𝗶𝗼𝗻 : 𝗦𝗶𝗻𝗴𝗹𝗲
┣ 📍 𝗙𝗿𝗼𝗺 : 𝗞𝘂𝗿𝗶𝗴𝗿𝗮𝗺, 𝗞𝗮𝗰𝗵𝗮𝗸𝗮𝘁𝗮
┃
┣━━━ ☎️ 𝗖𝗢𝗡𝗡𝗘𝗖𝗧 ━━━
┃
┣ 📘 𝗙𝗯 : Mohammad Maruf
┣ 💻 𝗚𝗛 : github.com/MaRuFx7
┣ 💚 𝗪𝗽 : wa.me/maruf_1718
┃
┗━━━━━━━━━━━━━━━━┛`;

 let attachment = null;
 let cachePath = null;

 try {
 cachePath = path.join(__dirname, "cache", `owner_${Date.now()}.jpg`);
 const res = await axios.get(photo, { responseType: "arraybuffer" });
 await fs.ensureDir(path.dirname(cachePath));
 await fs.writeFile(cachePath, Buffer.from(res.data));
 attachment = fs.createReadStream(cachePath);
 } catch {
 attachment = null;
 }

 api.sendMessage(
 attachment ? { body: msg, attachment } : { body: msg },
 event.threadID,
 () => {
 if (cachePath && fs.existsSync(cachePath)) fs.unlinkSync(cachePath);
 },
 event.messageID
 );
 }
};