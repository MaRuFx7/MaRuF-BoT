const createFuncMessage = global.utils.message;
const handlerCheckDB = require("./handlerCheckData.js");

module.exports = (
  api,
  threadModel,
  userModel,
  dashBoardModel,
  globalModel,
  usersData,
  threadsData,
  dashBoardData,
  globalData
) => {
  const fs = require("fs");
  const path = require("path");
  const handlerEvents = require(
    process.env.NODE_ENV == "development" &&
      fs.existsSync(path.join(__dirname, "handlerEvents.dev.js"))
      ? "./handlerEvents.dev.js"
      : "./handlerEvents.js"
  )(
    api,
    threadModel,
    userModel,
    dashBoardModel,
    globalModel,
    usersData,
    threadsData,
    dashBoardData,
    globalData
  );

  return async function (event) {
    // ✅ Anti-Inbox Protection (E2EE messages are never normal inbox spam)
    if (
      !event.isE2EE &&
      global.GoatBot.config.antiInbox == true &&
      (event.senderID == event.threadID ||
        event.userID == event.senderID ||
        event.isGroup == false) &&
      (event.senderID || event.userID || event.isGroup == false)
    )
      return;

    const message = createFuncMessage(api, event);
    await handlerCheckDB(usersData, threadsData, event);

    const handlerChat = await handlerEvents(event, message);
    if (!handlerChat) return;

    const {
      onAnyEvent,
      onFirstChat,
      onStart,
      onChat,
      onReply,
      onEvent,
      handlerEvent,
      onReaction,
      typ,
      presence,
      read_receipt
    } = handlerChat;

    onAnyEvent();

    switch (event.type) {
      case "message":
      case "message_reply":
      case "message_unsend":
        onFirstChat();
        onChat();
        onStart();
        onReply();
        break;

      case "event":
        handlerEvent();
        onEvent();
        break;

      case "message_reaction":
        onReaction();

        try {
          const cfg = global.GoatBot.config.reactUnsend || {};
          const reaction = typeof event.reaction === "string" ? event.reaction.trim() : "";
          const messageID = event.messageID == null ? "" : String(event.messageID);
          const reactorID = event.userID == null ? "" : String(event.userID);
          const adminIDs = (global.GoatBot.config.adminBot || []).map(String);
          const emojis = Array.isArray(cfg.emojis) ? cfg.emojis.map(String) : [];
          const isAdmin = adminIDs.includes(reactorID);

          if (
            cfg.enable === true &&
            messageID &&
            reaction &&
            emojis.includes(reaction) &&
            (cfg.onlyAdmin !== true || isAdmin)
          ) {
            if (typeof api.unsendMessage !== "function")
              throw new Error("unsendMessage is not available");

            await new Promise((resolve, reject) => {
              let settled = false;
              const finish = error => {
                if (settled) return;
                settled = true;
                error ? reject(error) : resolve();
              };

              try {
                const result = api.unsendMessage(messageID, finish);
                if (result && typeof result.then === "function")
                  result.then(() => finish(), finish);
                else if (api.unsendMessage.length < 2)
                  finish();
              } catch (error) {
                finish(error);
              }
            });

            global.utils.log.info("REACT-UNSEND", `Removed message ${messageID} after ${reaction} reaction from ${reactorID}`);
          }
        } catch (err) {
          global.utils.log.err("REACT-UNSEND", "Could not remove reacted message", err);
        }

        break;

      case "typ":
        typ();
        break;

      case "presence":
        presence();
        break;

      case "read_receipt":
        read_receipt();
        break;

      default:
        break;
    }
  };
};
