const axios = require("axios");

const API_URL = "https://marufx7.vercel.app/memes";

module.exports = {
  config: {
    name: "memes",
    aliases: ["meme"],
    version: "1.0.0",
    author: "𝐌𝐚𝐑𝐮𝐅",
    countDown: 2,
    role: 0,
    shortDescription: { en: "Get a random meme" },
    longDescription: { en: "Fetch and send a random meme with caption." },
    description: { en: "Get random memes." },
    category: "fun",
    guide: { en: "{pn}" }
  },

  onStart: async function ({ message }) {
    try {
      const { data } = await axios.get(API_URL, {
        timeout: 15000
      });

      if (!data?.ok || !data?.image) {
        return message.reply("❌ Unable to fetch a meme. Try again.");
      }

      const attachment = await global.utils.getStreamFromURL(data.image);

      return message.reply({
        body: "⎯⎯ এই নে তোর meme 😂🐸",
        attachment
      });

    } catch (error) {
      console.error("Memes Error:", error);
      return message.reply("❌ Failed to load meme. Please try again.");
    }
  }
};