"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("bootstrap recovery handler can be registered without loading a legacy FCA package", () => {
  const source = fs.readFileSync(path.join(__dirname, "bootstrapRecovery.js"), "utf8");
  assert.equal(source.includes("@eryxenx/fca"), false);
  const recovery = require("./bootstrapRecovery");
  assert.equal(typeof recovery.bootstrapFacebookLogin, "function");
});

test("bootstrap recovery uses the shared OmegA-FCA provider", () => {
  const source = fs.readFileSync(path.join(__dirname, "bootstrapRecovery.js"), "utf8");
  assert.equal(source.includes('require("../bot/login/fcaProvider")'), true);
  assert.equal(source.includes("loadFcaProvider(config)"), true);
  assert.equal(source.includes("buildFcaLoginOptions(config, botId)"), true);
});
