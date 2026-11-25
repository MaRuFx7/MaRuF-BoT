"use strict";

const fs = require("fs");
const path = require("path");

const KNOWN_PROVIDERS = [
  { packageName: "@nirzon-islam/omega-fca", provider: "omega", supportsE2EE: true },
  { packageName: "@eryxenx/fca", provider: "eryxenx", supportsE2EE: false },
  { packageName: "fca-unofficial", provider: "fca-unofficial", supportsE2EE: false }
];

function normalizeLoginExport(loaded, packageName) {
  const candidates = [loaded, loaded?.default, loaded?.login, loaded?.default?.login];
  const login = candidates.find(candidate => typeof candidate === "function");
  if (!login) throw new TypeError(packageName + " does not expose a supported callable login export");
  return login;
}

function readPackageVersion(packageJsonPath, expectedName) {
  try {
    const metadata = JSON.parse(fs.readFileSync(packageJsonPath, "utf8"));
    if ((!metadata.name || metadata.name === expectedName) && typeof metadata.version === "string" && metadata.version.trim()) {
      return metadata.version.trim();
    }
  } catch {}
  return null;
}

function packageVersion(packageName, resolvePackage = require.resolve, rootDir = process.cwd()) {
  // Prefer the package.json export when the package exposes it.
  try {
    const metadataPath = resolvePackage(packageName + "/package.json");
    const version = readPackageVersion(metadataPath, packageName);
    if (version) return version;
  } catch {}

  // Packages commonly place their entry point under dist/, lib/ or build/.
  // Walk upwards from the resolved entry until the matching package root is found.
  try {
    let directory = path.dirname(resolvePackage(packageName));
    for (;;) {
      const version = readPackageVersion(path.join(directory, "package.json"), packageName);
      if (version) return version;
      const parent = path.dirname(directory);
      if (parent === directory) break;
      directory = parent;
    }
  } catch {}

  // Last-resort metadata source for npm lockfile v2/v3 and legacy v1.
  try {
    const lock = JSON.parse(fs.readFileSync(path.join(rootDir, "package-lock.json"), "utf8"));
    const locked = lock.packages?.["node_modules/" + packageName]?.version ||
      lock.dependencies?.[packageName]?.version;
    if (typeof locked === "string" && locked.trim()) return locked.trim();
  } catch {}
  return "unknown";
}

/**
 * Resolve the first installed, known FCA provider unless the user explicitly
 * selected one. This keeps the Agent and normal login on the same installed
 * implementation without hard-coding a legacy package.
 */
function declaredProviders(rootDir = process.cwd()) {
  try {
    const manifest = JSON.parse(fs.readFileSync(path.join(rootDir, "package.json"), "utf8"));
    const declared = { ...manifest.dependencies, ...manifest.optionalDependencies };
    return KNOWN_PROVIDERS.filter(item => Object.prototype.hasOwnProperty.call(declared, item.packageName));
  } catch {
    return [];
  }
}

function loadFcaProvider(config = {}, loadPackage = require, env = process.env, rootDir = process.cwd()) {
  const configured = String(
    config.fcaPackage || config.fca?.package || env.GOATBOT_FCA_PACKAGE || ""
  ).trim();

  const declared = declaredProviders(rootDir);
  const candidates = configured
    ? KNOWN_PROVIDERS.filter(item => item.packageName === configured)
    : declared.length
      ? declared
      : KNOWN_PROVIDERS.filter(item => item.provider === "omega");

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
      version: packageVersion(item.packageName, require.resolve, rootDir),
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

module.exports = { KNOWN_PROVIDERS, loadFcaProvider, packageVersion, buildFcaLoginOptions };
