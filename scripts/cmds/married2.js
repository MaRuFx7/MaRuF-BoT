"use strict";

const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");

const API_JSON_URL = "https://xrahat-dev-api.vercel.app/raw/All-Api";

module.exports = {
 config: {
 name: "married2",
 version: "2.0",
 author: "🔰𝐑𝐀𝐇𝐀𝐓 𝐈𝐒𝐋𝐀𝐌🔰",
 countDown: 5,
 role: 0,
 description: "Image generate",
 category: "image",
 guide: "{pn} @mention / reply / uid / link"
 },

 onStart: async function ({ api, event, args, message }) {
 let outPath;

 try {
 async function getUIDByFullName(threadID, body) {
 if (!body.includes("@")) return null;

 const match = body.match(/@(.+)/);
 if (!match) return null;

 const targetName = match[1]
 .trim()
 .toLowerCase()
 .replace(/\s+/g, " ");

 const threadInfo = await api.getThreadInfo(threadID);
 const users = threadInfo.userInfo || [];

 const user = users.find(u => {
 if (!u.name) return false;

 const fullName = u.name
 .trim()
 .toLowerCase()
 .replace(/\s+/g, " ");

 return fullName === targetName;
 });

 return user ? user.id : null;
 }

 async function getApiList(commandName) {
 const res = await axios.get(API_JSON_URL, {
 timeout: 15000
 });

 const data = res.data || {};
 const cmdData = data[commandName];

 if (!cmdData || !cmdData.api) {
 throw new Error(`❌ "${commandName}" API পাওয়া যায়নি`);
 }

 return [cmdData.api, ...(cmdData.backupApis || [])]
 .filter(Boolean);
 }

 async function generateFrameWithFallback({
 senderID,
 mention,
 credit,
 apiList
 }) {
 let lastError = null;

 for (const baseApi of apiList) {
 const cleanBase = baseApi.replace(/\/+$/, "");

 const apiUrl =
 `${cleanBase}/api/frame?type=married2` +
 `&senderId=${encodeURIComponent(senderID)}` +
 `&mentionId=${encodeURIComponent(mention)}` +
 `&credit=${encodeURIComponent(credit)}`;

 try {
 const response = await axios.get(apiUrl, {
 timeout: 30000,
 responseType: "json"
 });

 const data = response.data;

 if (data.image && data.captionTemplate) {
 return {
 imageBuffer: Buffer.from(data.image, "base64"),
 captionTemplate: data.captionTemplate
 };
 }

 throw new Error("❌ API Error");
 } catch (error) {
 lastError = error;

 if (
 error.response?.status === 401 &&
 error.response?.data?.error
 ) {
 throw new Error(error.response.data.error);
 }
 }
 }

 throw lastError || new Error("❌ API কাজ করছে না");
 }

 let mention;
 let mentionName;

 if (event.type === "message_reply") {
 mention = event.messageReply.senderID;
 } else if (args[0]) {
 if (args[0].includes(".com/")) {
 mention = await api.getUID(args[0]);
 } else if (args.join(" ").includes("@")) {
 mention = Object.keys(event.mentions || {})[0];

 if (!mention) {
 mention = await getUIDByFullName(
 event.threadID,
 args.join(" ")
 );
 }
 } else {
 mention = args[0];
 }
 } else {
 return message.reply("❌ Please mention a user");
 }

 if (!mention) {
 return message.reply(
 "❌ User not found 🐸\nPlease check the profile"
 );
 }

 const userInfo = await api.getUserInfo(mention);
 mentionName = userInfo[mention]?.name || "Unknown";

 const senderID = event.senderID;
 const credit = "🔰𝐑𝐀𝐇𝐀𝐓 𝐈𝐒𝐋𝐀𝐌🔰";

 const waiting = await message.reply("⏳ Please wait...");

 try {
 const apiConfigList = await getApiList(
 module.exports.config.name
 );

 const { imageBuffer, captionTemplate } =
 await generateFrameWithFallback({
 senderID,
 mention,
 credit,
 apiList: apiConfigList
 });

 const finalCaption = captionTemplate.replace(
 /{{name}}/g,
 mentionName
 );

 outPath = path.join(
 __dirname,
 `married2_${Date.now()}.png`
 );

 await fs.writeFile(outPath, imageBuffer);

 await api.unsendMessage(waiting.messageID);

 await message.reply({
 body: finalCaption,
 mentions: [
 {
 tag: mentionName,
 id: mention
 }
 ],
 attachment: fs.createReadStream(outPath)
 });
 } finally {
 if (outPath) {
 setTimeout(async () => {
 try {
 await fs.unlink(outPath);
 } catch (e) {}
 }, 5000);
 }
 }
 } catch (error) {
 return message.reply(`⚠️ ${error.message}`);
 }
 }
};