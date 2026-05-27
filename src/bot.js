/**
 * XAUUSDT Gold Signal Bot v2
 * ─────────────────────────────────────────────────────
 * ฟีเจอร์:
 *   • ดึงราคาจาก Binance (ไม่ต้อง API Key)
 *   • วิเคราะห์ RSI + MA Crossover + Bollinger Bands + MACD
 *   • คำนวณ Stop Loss / Take Profit แบบ % และ ATR-based
 *   • แจ้งเตือน Telegram พร้อม SL/TP ทุกสัญญาณ
 *   • บันทึก log ลงไฟล์ signals.json (ให้ dashboard อ่าน)
 * ─────────────────────────────────────────────────────
 * ติดตั้ง: npm install
 * รัน    : node src/bot.js
 */

const cron = require("node-cron");
const path = require("path");
const strategy = require("./strategy");
const { DEFAULT_CONFIG, PATHS } = require("./config");
const { loadDotEnv, buildConfig, parseBoolean, parseNumber, loadJson, saveJson } = require("./utils");

loadDotEnv(path.join(__dirname, "..", ".env"));

const CLI_ARGS = process.argv.slice(2);
const CONFIG_CLI_MAP = {
  "--symbol": "SYMBOL",
  "--interval": "INTERVAL",
  "--candles": "CANDLES",
  "--cron": "CRON_SCHEDULE",
  "--schedule": "CRON_SCHEDULE",
  "--pctSL": "PCT_SL",
  "--pctTP": "PCT_TP",
  "--atrPeriod": "ATR_PERIOD",
  "--atrSlMult": "ATR_SL_MULT",
  "--atrTpMult": "ATR_TP_MULT",
  "--rsiOversold": "RSI_OVERSOLD",
  "--rsiOverbought": "RSI_OVERBOUGHT",
  "--minSignals": "MIN_SIGNALS_TO_ALERT",
  "--trendFilter": "TREND_FILTER_ENABLED",
  "--trendEma": "TREND_EMA_PERIOD",
  "--notifyNeutral": "NOTIFY_NEUTRAL",
  "--telegramToken": "TELEGRAM_BOT_TOKEN",
  "--telegramChatId": "TELEGRAM_CHAT_ID",
  "--logFile": "LOG_FILE",
};

const CONFIG_ENV_MAP = {
  SYMBOL: "SYMBOL",
  INTERVAL: "INTERVAL",
  CANDLES: "CANDLES",
  CRON_SCHEDULE: "CRON_SCHEDULE",
  PCT_SL: "PCT_SL",
  PCT_TP: "PCT_TP",
  ATR_PERIOD: "ATR_PERIOD",
  ATR_SL_MULT: "ATR_SL_MULT",
  ATR_TP_MULT: "ATR_TP_MULT",
  RSI_OVERSOLD: "RSI_OVERSOLD",
  RSI_OVERBOUGHT: "RSI_OVERBOUGHT",
  MIN_SIGNALS_TO_ALERT: "MIN_SIGNALS_TO_ALERT",
  TREND_FILTER_ENABLED: "TREND_FILTER_ENABLED",
  TREND_EMA_PERIOD: "TREND_EMA_PERIOD",
  NOTIFY_NEUTRAL: "NOTIFY_NEUTRAL",
  TELEGRAM_BOT_TOKEN: "TELEGRAM_BOT_TOKEN",
  TELEGRAM_CHAT_ID: "TELEGRAM_CHAT_ID",
  LOG_FILE: "LOG_FILE",
};

const CONFIG = buildConfig(DEFAULT_CONFIG, CLI_ARGS, CONFIG_CLI_MAP, CONFIG_ENV_MAP);
CONFIG.TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
CONFIG.TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID;
CONFIG.CRON_SCHEDULE = process.env.CRON_SCHEDULE || CONFIG.CRON_SCHEDULE;
CONFIG.NOTIFY_NEUTRAL = process.env.NOTIFY_NEUTRAL === undefined ? CONFIG.NOTIFY_NEUTRAL : parseBoolean(process.env.NOTIFY_NEUTRAL, CONFIG.NOTIFY_NEUTRAL);
CONFIG.LOG_FILE = CONFIG.LOG_FILE || PATHS.SIGNALS;

const hasArg = (name) => CLI_ARGS.includes(name);


const fmt = strategy.fmt;
const nowTH = strategy.nowTH;

const TELEGRAM_DISABLED = hasArg("--noTelegram");

async function saveLog(entry) {
  const logs = loadJson(CONFIG.LOG_FILE, []);
  logs.unshift(entry);
  if (logs.length > CONFIG.MAX_LOG) logs.length = CONFIG.MAX_LOG;
  saveJson(CONFIG.LOG_FILE, logs);
}

async function sendTelegram(text) {
  if (!CONFIG.TELEGRAM_BOT_TOKEN || !CONFIG.TELEGRAM_CHAT_ID || TELEGRAM_DISABLED) {
    throw new Error("Telegram is disabled or missing credentials");
  }

  const res = await fetch(
    `https://api.telegram.org/bot${CONFIG.TELEGRAM_BOT_TOKEN}/sendMessage`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: CONFIG.TELEGRAM_CHAT_ID, text }),
    }
  );
  if (!res.ok) throw new Error(`Telegram ${res.status}: ${await res.text()}`);
}

function shouldNotify(analysis) {
  return analysis.overallSignal !== "NEUTRAL" || CONFIG.NOTIFY_NEUTRAL;
}

function buildMessage(analysis) {
  const { current, change, changePct, indicators, buyCount, sellCount, overallSignal, confidence, sltp, interval, timestampTH } = analysis;
  const emo = overallSignal === "BUY" ? "📈" : overallSignal === "SELL" ? "📉" : "⏸";
  const sig = (s) => s === "BUY" ? "🟢" : s === "SELL" ? "🔴" : "⚪";
  const chg = (change >= 0 ? "+" : "") + fmt(change) + " (" + (changePct >= 0 ? "+" : "") + fmt(changePct, 2) + "% )";
  const indLines = indicators.map(i => `${sig(i.signal)} ${i.name}: ${i.note}`).join("\n");

  let sltpBlock = "";
  if (sltp) {
    const dir = overallSignal === "BUY" ? "BUY  🟢" : "SELL 🔴";
    sltpBlock =
      `\n━━━━━━━━━━━━━━━━━━\n` +
      `💹 Entry Zone (${dir})\n` +
      `📌 Entry  : $${fmt(current)}\n\n` +
      `📐 % Based (SL ${CONFIG.PCT_SL}% / TP ${CONFIG.PCT_TP}%)\n` +
      `🛑 SL : $${fmt(sltp.pctSL)}   🎯 TP : $${fmt(sltp.pctTP)}\n\n` +
      (sltp.atrSL
        ? `📐 ATR Based (×${CONFIG.ATR_SL_MULT} / ×${CONFIG.ATR_TP_MULT})  ATR=${fmt(sltp.atr, 2)}\n` +
          `🛑 SL : $${fmt(sltp.atrSL)}   🎯 TP : $${fmt(sltp.atrTP)}\n`
        : "");
  }

  return (
    `${emo} GOLD SIGNAL — ${overallSignal}  [${interval}]\n` +
    `━━━━━━━━━━━━━━━━━━\n` +
    `💰 ราคา: $${fmt(current)}  ${chg}\n` +
    `━━━━━━━━━━━━━━━━━━\n` +
    `${indLines}\n` +
    `━━━━━━━━━━━━━━━━━━\n` +
    `🎯 สัญญาณ: ${overallSignal}  ความเชื่อมั่น: ${confidence}%\n` +
    `   BUY ${buyCount} · SELL ${sellCount} · NEUTRAL ${indicators.length - buyCount - sellCount}` +
    sltpBlock +
    `\n━━━━━━━━━━━━━━━━━━\n` +
    `⏰ ${timestampTH}`
  );
}

async function runBot() {
  console.log(`\n[${nowTH()}] ▶ ตรวจสัญญาณ ${CONFIG.SYMBOL}...`);
  try {
    const candles = await strategy.fetchCandles(CONFIG.SYMBOL, CONFIG.INTERVAL, CONFIG.CANDLES);
    const analysis = strategy.analyze(candles, CONFIG);

    console.log(`  ราคา   : $${fmt(analysis.current)}`);
    console.log(`  สัญญาณ : ${analysis.overallSignal} (${analysis.confidence}%)`);
    analysis.indicators.forEach(i =>
      console.log(`  [${i.signal.padEnd(7)}] ${i.name}: ${i.note}`)
    );
    if (analysis.sltp) {
      const s = analysis.sltp;
      console.log(`  SL(%)  : $${fmt(s.pctSL)}  TP(%)  : $${fmt(s.pctTP)}`);
      if (s.atrSL) console.log(`  SL(ATR): $${fmt(s.atrSL)}  TP(ATR): $${fmt(s.atrTP)}  ATR=${fmt(s.atr,2)}`);
    }

    saveLog(analysis);

    if (shouldNotify(analysis)) {
      if (!TELEGRAM_DISABLED && CONFIG.TELEGRAM_BOT_TOKEN && CONFIG.TELEGRAM_CHAT_ID) {
        await sendTelegram(buildMessage(analysis));
        console.log(`  ✅ ส่ง Telegram แล้ว`);
      } else {
        console.log(`  ⚠️ Telegram disabled or missing token/chat id`);
      }
    } else {
      console.log(`  ⏸  NEUTRAL — ไม่ส่งแจ้งเตือน`);
    }
  } catch (err) {
    console.error(`  ❌ ${err.message}`);
    try {
      if (!TELEGRAM_DISABLED && CONFIG.TELEGRAM_BOT_TOKEN && CONFIG.TELEGRAM_CHAT_ID) {
        await sendTelegram(`⚠️ <b>Gold Bot Error</b>\n${err.message}\n⏰ ${nowTH()}`);
      }
    } catch {}
  }
}

const runOnce = hasArg("--once");

console.log("═══════════════════════════════════");
console.log("  XAUUSDT Gold Signal Bot v2");
console.log(`  Symbol  : ${CONFIG.SYMBOL} | TF: ${CONFIG.INTERVAL}`);
console.log(`  SL/TP % : ${CONFIG.PCT_SL}% / ${CONFIG.PCT_TP}%`);
console.log(`  SL/TP ATR: ×${CONFIG.ATR_SL_MULT} / ×${CONFIG.ATR_TP_MULT}`);
console.log(`  Cron    : ${CONFIG.CRON_SCHEDULE}`);
console.log("═══════════════════════════════════");

if (runOnce) {
  runBot();
} else {
  runBot();
  cron.schedule(CONFIG.CRON_SCHEDULE, runBot);
}
