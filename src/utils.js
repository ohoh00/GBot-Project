const fs = require("fs");
const path = require("path");

function loadDotEnv(envFile) {
  if (!fs.existsSync(envFile)) return;
  const lines = fs.readFileSync(envFile, "utf8").split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const eqIndex = trimmed.indexOf("=");
    if (eqIndex === -1) continue;

    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }

    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

function parseBoolean(value, fallback) {
  if (value === undefined) return fallback;
  return String(value).toLowerCase() !== "false";
}

function parseNumber(value, fallback) {
  if (value === undefined) return fallback;
  const num = Number(value);
  return Number.isNaN(num) ? fallback : num;
}

function getArgValue(args, name, def) {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : def;
}

function buildConfig(defaultConfig, args, cliMap, envMap) {
  const config = { ...defaultConfig };

  Object.entries(cliMap).forEach(([arg, key]) => {
    const value = getArgValue(args, arg, undefined);
    if (value === undefined) return;
    if (typeof config[key] === "boolean") {
      config[key] = parseBoolean(value, config[key]);
    } else if (typeof config[key] === "number") {
      config[key] = parseNumber(value, config[key]);
    } else {
      config[key] = value;
    }
  });

  Object.entries(envMap).forEach(([key, envKey]) => {
    if (process.env[envKey] === undefined) return;
    if (typeof config[key] === "boolean") {
      config[key] = parseBoolean(process.env[envKey], config[key]);
    } else if (typeof config[key] === "number") {
      config[key] = parseNumber(process.env[envKey], config[key]);
    } else {
      config[key] = process.env[envKey];
    }
  });

  return config;
}

function ensureDirectory(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function loadJson(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

function saveJson(filePath, data) {
  ensureDirectory(path.dirname(filePath));
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf8");
}

module.exports = {
  loadDotEnv,
  parseBoolean,
  parseNumber,
  getArgValue,
  buildConfig,
  ensureDirectory,
  loadJson,
  saveJson,
};
