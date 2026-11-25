"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const fs = require("fs");
const os = require("os");
const { loadFcaProvider, packageVersion, buildFcaLoginOptions } = require("./fcaProvider");

test("uses only the FCA declared by the bot package and never falls back to legacy FCA", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "omega-fca-selected-"));
  try {
    fs.writeFileSync(path.join(root, "package.json"), JSON.stringify({
      dependencies: { "@nirzon-islam/omega-fca": "0.2.3-beta.2" }
    }));
    const tried = [];
    assert.throws(() => loadFcaProvider({}, name => {
      tried.push(name);
      const error = new Error("missing");
      error.code = "MODULE_NOT_FOUND";
      throw error;
    }, {}, root), /No supported FCA provider is installed/);
    assert.deepEqual(tried, ["@nirzon-islam/omega-fca"]);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("explicit config provider takes priority and does not fall back", () => {
  const login = () => {};
  const selected = loadFcaProvider({ fcaPackage: "@eryxenx/fca" }, name => {
    assert.equal(name, "@eryxenx/fca");
    return { default: login };
  });
  assert.equal(selected.login, login);
  assert.equal(selected.provider, "eryxenx");

  assert.throws(
    () => loadFcaProvider({ fcaPackage: "@eryxenx/fca" }, () => { throw new Error("missing"); }),
    /Configured FCA package .* could not be loaded/
  );
});

test("supports CommonJS, default, and named login exports", () => {
  for (const exported of [() => {}, { default: () => {} }, { login: () => {} }, { default: { login: () => {} } }]) {
    const selected = loadFcaProvider({ fcaPackage: "@nirzon-islam/omega-fca" }, () => exported);
    assert.equal(typeof selected.login, "function");
  }
});

test("does not load arbitrary or legacy dependencies when no FCA is declared", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "omega-fca-no-dependency-"));
  try {
    fs.writeFileSync(path.join(root, "package.json"), JSON.stringify({ dependencies: {} }));
    const tried = [];
    assert.throws(() => loadFcaProvider({}, name => {
      tried.push(name);
      throw new Error("missing");
    }, {}, root), /No supported FCA provider is installed/);
    assert.deepEqual(tried, ["@nirzon-islam/omega-fca"]);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("rejects unknown explicitly configured package names", () => {
  assert.throws(
    () => loadFcaProvider({ fcaPackage: "some-random-package" }, () => { throw new Error("must not load"); }),
    /Unsupported FCA package configured/
  );
});

test("builds shared options and keeps E2EE opt-in", () => {
  const options = buildFcaLoginOptions({ optionsFca: { listenEvents: true } }, "123456789", {});
  assert.equal(options.listenEvents, true);
  assert.equal(options.e2ee, undefined);
});

test("does not pass OmegA E2EE options to another provider", () => {
  assert.throws(
    () => buildFcaLoginOptions({ e2ee: { enable: true } }, "123456789", {}, require, { provider: "eryxenx" }),
    /does not support OmegA E2EE/
  );
});

test("validates account-bound Signal configuration for OmegA E2EE", () => {
  assert.throws(
    () => buildFcaLoginOptions({ e2ee: { enable: true } }, "123456789", {}, require, { provider: "omega" }),
    /OMEGA_E2EE_ENCRYPTION_KEY/
  );
  const env = {
    OMEGA_E2EE_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
    OMEGA_E2EE_DEVICE_ID: "42",
    OMEGA_E2EE_SIGNAL_MODULE: "signal-test",
    OMEGA_E2EE_STORAGE_PATH: "/tmp/omega-signal"
  };
  const signalModule = { PrivateKey: { generate() {} } };
  const options = buildFcaLoginOptions(
    { e2ee: { enable: true } },
    "123456789",
    env,
    () => signalModule,
    { provider: "omega" }
  );
  assert.equal(options.e2ee.enabled, true);
  assert.equal(options.e2ee.localDeviceId, 42);
  assert.equal(options.e2ee.storagePath, path.join("/tmp/omega-signal", "123456789"));
  assert.equal(options.e2ee.encryptionKey.length, 32);
  assert.equal(options.e2ee.signalModule, signalModule);
});

test("reads provider version from package root when entry point is nested in dist", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "omega-fca-version-"));
  try {
    const dist = path.join(root, "dist");
    fs.mkdirSync(dist);
    fs.writeFileSync(path.join(root, "package.json"), JSON.stringify({
      name: "@nirzon-islam/omega-fca",
      version: "0.2.3-beta.2"
    }));
    const version = packageVersion("@nirzon-islam/omega-fca", name => {
      if (name.endsWith("/package.json")) throw new Error("package.json export is not exposed");
      return path.join(dist, "index.js");
    }, root);
    assert.equal(version, "0.2.3-beta.2");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("uses installed lockfile metadata as a version fallback", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "omega-fca-lock-"));
  try {
    fs.writeFileSync(path.join(root, "package-lock.json"), JSON.stringify({
      lockfileVersion: 2,
      packages: {
        "node_modules/@nirzon-islam/omega-fca": { version: "0.2.3-beta.2" }
      }
    }));
    const version = packageVersion("@nirzon-islam/omega-fca", () => {
      throw new Error("package metadata unavailable");
    }, root);
    assert.equal(version, "0.2.3-beta.2");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
