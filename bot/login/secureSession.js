"use strict";

const fs = require("fs");
const path = require("path");

const MAX_APPSTATE_BYTES = 64 * 1024;
const READY_TIMEOUT_MS = 45_000;

function parseCookieHeader(raw) {
  const source = raw.trim().replace(/^cookie\s*:/i, "").trim();
  if (!source || !source.includes("=")) throw new Error("Appstate must be JSON or a cookie string");

  const now = new Date().toISOString();
  const state = [];
  for (const part of source.split(";")) {
    const item = part.trim();
    if (!item) continue;
    const separator = item.indexOf("=");
    if (separator <= 0) throw new Error("Cookie string contains an invalid entry");
    const key = item.slice(0, separator).trim();
    const value = item.slice(separator + 1).trim();
    if (!/^[!#$%&'*+.^_\`|~0-9A-Za-z-]+$/.test(key) || !value) {
      throw new Error("Cookie string contains an invalid entry");
    }
    state.push({
      key,
      value,
      domain: ".facebook.com",
      path: "/",
      hostOnly: false,
      creation: now,
      lastAccessed: now
    });
  }
  return state;
}

function validateAppState(raw, expectedBotId) {
  if (typeof raw !== "string" || Buffer.byteLength(raw, "utf8") > MAX_APPSTATE_BYTES) {
    throw new Error("Appstate is missing or exceeds the 64 KiB limit");
  }

  let state;
  try { state = JSON.parse(raw); }
  catch { state = parseCookieHeader(raw); }
  if (!Array.isArray(state) || state.length < 2 || state.length > 500) {
    throw new Error("Appstate must contain between 2 and 500 cookies");
  }

  const cookies = new Map();
  for (const item of state) {
    if (!item || typeof item !== "object" || Array.isArray(item) ||
        typeof (item.key || item.name) !== "string" || typeof item.value !== "string" ||
        typeof item.domain !== "string" || !/(^|\.)facebook\.com$/i.test(item.domain.replace(/^\./, ""))) {
      throw new Error("Appstate contains an invalid Facebook cookie");
    }
    if (item.value.length > 16_384) throw new Error("Appstate cookie value is too large");
    cookies.set(item.key || item.name, item.value);
  }

  const accountId = cookies.get("c_user");
  const targetId = expectedBotId || accountId;
  if (typeof targetId !== "string" || !/^\d{5,30}$/.test(targetId)) {
    throw new Error("Appstate does not contain a valid account ID");
  }
  if (accountId !== targetId || !cookies.get("xs")) {
    throw new Error("Appstate account does not match the requested Bot ID");
  }
  return state.map(item => {
    const { name, ...rest } = item;
    return {
      ...rest,
      key: item.key || name,
      domain: item.domain || ".facebook.com",
      path: item.path || "/",
      hostOnly: item.hostOnly ?? false
    };
  });
}
function writeAppStateAtomic(filePath, state) {
  const target = path.resolve(filePath);
  const directory = path.dirname(target);
  const temp = path.join(directory, ".account-recovery-" + process.pid + "-" + Date.now() + ".tmp");
  const data = JSON.stringify(state);
  let fd;
  try {
    fd = fs.openSync(temp, "wx", 0o600);
    fs.writeFileSync(fd, data, "utf8");
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = undefined;
    fs.renameSync(temp, target);
    try { fs.chmodSync(target, 0o600); } catch {}
  } catch (error) {
    if (fd !== undefined) try { fs.closeSync(fd); } catch {}
    try { fs.unlinkSync(temp); } catch {}
    throw error;
  }
}

function loginCandidate(login, appState, options = {}, timeoutMs = READY_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => finish(new Error("Facebook login timed out")), timeoutMs);
    function finish(error, api) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else if (!api || typeof api.listenMqtt !== "function" ||
          typeof api.getCurrentUserID !== "function") reject(new Error("FCA returned an invalid API"));
      else resolve(api);
    }
    try {
      login({ appState }, { ...options, emitReady: true }, finish);
    } catch (error) { finish(error); }
  });
}

function listenUntilReady(api, callback, timeoutMs = READY_TIMEOUT_MS, stableMs = 10_000) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let readyEvent = null;
    let stableTimer = null;
    const timer = setTimeout(() => finish(new Error("Facebook MQTT readiness timed out")), timeoutMs);
    function finish(error, value) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (stableTimer) clearTimeout(stableTimer);
      if (error) reject(error); else resolve(value);
    }
    function connectionError(first, second) {
      for (const value of [first, second]) {
        if (value instanceof Error) return value;
        if (value && typeof value === "object" &&
            (value.type === "stop_listen" || value.type === "account_inactive" ||
             value.type === "login_blocked" || value.error)) {
          const reason = [value.error, value.type].find(item =>
            typeof item === "string" &&
            /^(login_blocked|account_inactive|stop_listen|not_logged_in|connection_refused|server_unavailable|checkpoint)$/i.test(item)
          );
          return new Error("Facebook MQTT connection rejected the candidate session" +
            (reason ? " (" + reason + ")" : ""));
        }
      }
      return null;
    }
    try {
      // Keep the actual listener handle so the caller can stop/restart this
      // exact MQTT listener after the account swap.
      const listener = api.listenMqtt((first, second) => {
        const event = second || first;
        const error = connectionError(first, second);
        if (error) {
          if (!readyEvent || !settled) return finish(error);
          callback(first, second);
          return;
        }
        if (event && event.type === "ready" && !readyEvent) {
          readyEvent = event;
          stableTimer = setTimeout(() => finish(null, listener), stableMs);
          return;
        }
        callback(first, second);
      });
    } catch (error) { finish(error); }
  });
}
module.exports = {
  MAX_APPSTATE_BYTES,
  READY_TIMEOUT_MS,
  validateAppState,
  writeAppStateAtomic,
  loginCandidate,
  listenUntilReady
};
