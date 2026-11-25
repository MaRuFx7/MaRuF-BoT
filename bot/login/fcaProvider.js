"use strict";

const fs = require("fs");
const path = require("path");

const KNOWN_PROVIDERS = [
  { packageName: "@nirzon-islam/omega-fca", provider: "omega", supportsE2EE: true },
  { packageName: "@eryxenx/fca", provider: "eryxenx", supportsE2EE: false },
  { packageName: "fca-unofficial", provider: "fca-unofficial", supportsE2EE: false }
];

function normalizeLoginExport(loaded, packageName) {
  const candidates = [
    loaded,
    loaded?.default,
    loaded?.login,
    loaded?.default?.login
  ];
  const login = candidates.find(candidate => typeof candidate === "function");
  if (!login) {
    throw new TypeError(packageName + " does not expose a supported callable login export");
  }
  return login;
}

function packageVersion(packageName, resolvePackage = require.resolve) {
  try {
    const entryPoint = resolvePackage(packageName);
    const packageJson = path.resolve(path.dirname(entryPoint), "..", "package.json");
    return JSON.parse(fs.readFileSync(packageJson, "utf8")).version || "unknown";
  } catch {
    return "unknown";
  }
}

/**
 * Resolve one known FCA provider. Explicit config/env selection wins; otherwise
 * use the first known provider that is actually installed. Never scan or load
 * arbitrary dependencies as an FCA implementation.
 */
function loadFcaProvider(config = {}, loadPackage = require, env = process.env) {
  const configured = String(
    config.fcaPackage || config.fca?.package || env.GOATBOT_FCA_PACKAGE || ""
  ).trim();

  const candidates = configured
    ? KNOWN_PROVIDERS.filter(item => item.packageName === configured)
    : KNOWN_PROVIDERS;

  if (configured && candidates.length === 0) {
    throw new Error(
      "Unsupported FCA package configured: " + configured +
      ". Supported packages: " + KNOWN_PROVIDERS.map(item => item.packageName).join(", ")
    );
  }

  const failures = [];
  for (const item of candidates) {
    let loaded;
    try {
      loaded = loadPackage(item.packageName);
    } catch (error) {
      failures.push(item.packageName + ": " + (error?.code || error?.message || "load failed"));
      if (configured) {
        throw new Error("Configured FCA package " + item.packageName + " could not be loaded", { cause: error });
      }
      continue;
    }

    const login = normalizeLoginExport(loaded, item.packageName);
    return {
      login,
      packageName: item.packageName,
      version: packageVersion(item.packageName),
      provider: item.provider,
      supportsE2EE: item.supportsE2EE
    };
  }

  throw new Error(
    "No supported FCA provider is installed. Install one of: " +
    KNOWN_PROVIDERS.map(item => item.packageName).join(", ") +
    (failures.length ? ". Checked: " + failures.join("; ") : "")
  );
}

/**
 * Keep common GoatBot options for every compatible FCA. OmegA-only E2EE
 * configuration is passed only to OmegA-FCA; other providers fail clearly
 * rather than receiving an option they cannot implement.
 */
function buildFcaLoginOptions(config = {}, accountId = "", env = process.env, loadModule = require, provider = null) {
  const options = { ...(config.optionsFca || {}) };
  if (config.e2ee?.enable !== true) return options;

  if (provider && provider.provider !== "omega") {
    throw new Error("The configured FCA provider does not support OmegA E2EE; disable e2ee.enable or select OmegA-FCA");
  }
  if (!/^\d{5,30}$/.test(String(accountId))) {
    throw new Error("OmegA E2EE requires a verified Facebook account ID");
  }

  const encodedKey = env.OMEGA_E2EE_ENCRYPTION_KEY;
  const moduleName = env.OMEGA_E2EE_SIGNAL_MODULE;
  const deviceId = Number(env.OMEGA_E2EE_DEVICE_ID);
  if (typeof encodedKey !== "string" || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encodedKey) ||
      !Number.isSafeInteger(deviceId) || deviceId < 1 || !moduleName) {
    throw new Error("OmegA E2EE is enabled but OMEGA_E2EE_ENCRYPTION_KEY (base64 32-byte key), OMEGA_E2EE_DEVICE_ID and OMEGA_E2EE_SIGNAL_MODULE are not configured");
  }
  const encryptionKey = Buffer.from(encodedKey, "base64");
  if (encryptionKey.length !== 32 || encryptionKey.toString("base64") !== encodedKey) {
    throw new Error("OMEGA_E2EE_ENCRYPTION_KEY must encode exactly 32 bytes");
  }

  let signalModule;
  try {
    signalModule = loadModule(moduleName);
  } catch (error) {
    throw new Error("Configured OMEGA_E2EE_SIGNAL_MODULE could not be loaded", { cause: error });
  }
  if (!signalModule || typeof signalModule.PrivateKey?.generate !== "function") {
    throw new TypeError("Configured Signal module is not compatible with OmegA-FCA");
  }

  const storageRoot = env.OMEGA_E2EE_STORAGE_PATH || path.join(process.cwd(), "data", "e2ee");
  options.e2ee = {
    enabled: true,
    storagePath: path.join(path.resolve(storageRoot), String(accountId)),
    encryptionKey,
    localDeviceId: deviceId,
    signalModule
  };
  return options;
}

module.exports = { KNOWN_PROVIDERS, loadFcaProvider, buildFcaLoginOptions };
