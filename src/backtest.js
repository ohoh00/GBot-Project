/**
 * Gold Signal Bot — Backtester
 * ─────────────────────────────────────────────────
 * ดึงข้อมลย้อนหลังจาก Binance แล้วจำลองสัา + SL/TP
 * บันทึกผลลัพเปน backtest_result.json
 *
 * รัน: node src/backtest.js
 * ตัวเลือก:
 *   node src/backtest.js --interval 1h --candles 500
 */

const path = require("path");
const strategy = require("./strategy");
const { DEFAULT_CONFIG, PATHS } = require("./config");
const { loadDotEnv, buildConfig, saveJson } = require("./utils");

loadDotEnv(path.join(__dirname, "..", ".env"));
const args     = process.argv.slice(2);
const getArg   = (key, def) => { const i = args.indexOf(key); return i >= 0 ? args[i+1] : def; };
const parseList = (key, def) => String(getArg(key, def)).split(",").map(s => s.trim()).filter(Boolean);

const CLI_ARGS = args;
const CONFIG_CLI_MAP = {
  "--symbol": "SYMBOL",
  "--interval": "INTERVAL",
  "--candles": "CANDLES",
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
  "--cooldown": "COOLDOWN_BARS",
  "--exitMode": "EXIT_MODE",
};
const CONFIG_ENV_MAP = {
  SYMBOL: "SYMBOL",
  INTERVAL: "INTERVAL",
  CANDLES: "CANDLES",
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
  COOLDOWN_BARS: "COOLDOWN_BARS",
  EXIT_MODE: "EXIT_MODE",
};

const CFG = buildConfig(DEFAULT_CONFIG, CLI_ARGS, CONFIG_CLI_MAP, CONFIG_ENV_MAP);
CFG.RESULT_FILE = PATHS.BACKTEST_RESULT;
CFG.OPTIMIZE_FILE = PATHS.BACKTEST_OPTIMIZE;

const SYMBOL   = CFG.SYMBOL;
const INTERVAL = CFG.INTERVAL;
const CANDLES  = CFG.CANDLES;
const EXIT_MODE = CFG.EXIT_MODE || "pct";
const MODE     = args.includes("--scan") || args.includes("--optimize") ? "scan" : "single";
const SCAN_INTERVALS = parseList("--scanIntervals", "15m,1h,4h");

const RUNTIME_CFG = {
  ...CFG,
  TREND_FILTER_ENABLED: getArg("--trendFilter", String(CFG.TREND_FILTER_ENABLED)).toLowerCase() !== "false",
  EXIT_MODE,
};

function simulateTrade(candles, index, signal, cfg) {
  const entry = candles[index].close;
  const atr = strategy.calcATR(candles.slice(0, index + 1), cfg.ATR_PERIOD);
  const sltp = strategy.calcSLTP(entry, signal, atr, cfg);
  const maxIndex = Math.min(index + cfg.MAX_HOLD_BARS, candles.length - 1);
  let outcome = "OPEN";
  let exitPrice = candles[maxIndex].close;
  let exitBar = maxIndex;

  for (let j = index + 1; j <= maxIndex; j++) {
    const bar = candles[j];
    const pctTpHit = signal === "BUY" ? bar.high >= sltp.pctTP : bar.low <= sltp.pctTP;
    const pctSlHit = signal === "BUY" ? bar.low <= sltp.pctSL : bar.high >= sltp.pctSL;
    const atrTpHit = sltp.atrTP ? (signal === "BUY" ? bar.high >= sltp.atrTP : bar.low <= sltp.atrTP) : false;
    const atrSlHit = sltp.atrSL ? (signal === "BUY" ? bar.low <= sltp.atrSL : bar.high >= sltp.atrSL) : false;

    if (cfg.EXIT_MODE === "atr" && (atrTpHit || atrSlHit)) {
      if (atrSlHit) {
        outcome = "SL";
        exitPrice = sltp.atrSL;
      } else {
        outcome = "TP";
        exitPrice = sltp.atrTP;
      }
      exitBar = j;
      break;
    }

    if (cfg.EXIT_MODE === "pct" && (pctTpHit || pctSlHit)) {
      if (pctSlHit) {
        outcome = "SL";
        exitPrice = sltp.pctSL;
      } else {
        outcome = "TP";
        exitPrice = sltp.pctTP;
      }
      exitBar = j;
      break;
    }

    if (cfg.EXIT_MODE === "both" && (pctTpHit || pctSlHit || atrTpHit || atrSlHit)) {
      if (pctSlHit || atrSlHit) {
        outcome = "SL";
        exitPrice = pctSlHit ? sltp.pctSL : sltp.atrSL;
      } else {
        outcome = "TP";
        exitPrice = pctTpHit ? sltp.pctTP : sltp.atrTP;
      }
      exitBar = j;
      break;
    }
  }

  const dir = signal === "BUY" ? 1 : -1;
  const pnlPct = (((exitPrice - entry) / entry) * 100) * dir;

  return {
    entry: +entry.toFixed(2),
    pctSL: +sltp.pctSL.toFixed(2),
    pctTP: +sltp.pctTP.toFixed(2),
    atrSL: sltp.atrSL ? +sltp.atrSL.toFixed(2) : null,
    atrTP: sltp.atrTP ? +sltp.atrTP.toFixed(2) : null,
    exitBar,
    outcome,
    exitPrice: +exitPrice.toFixed(2),
    pnlPct: +pnlPct.toFixed(3),
    barsHeld: exitBar - index,
    signal,
  };
}

function runBacktest(candles, cfg = RUNTIME_CFG) {
  const WARMUP = 50;
  const trades = [];
  let lastSignalIndex = -Infinity;
  let lastSignalType = null;

  for (let i = WARMUP; i < candles.length; i++) {
    const window = candles.slice(0, i + 1);
    const closes = window.map(c => c.close);
    const signalData = strategy.getSignal(closes, cfg);

    if (signalData.signal === "NEUTRAL") continue;
    if (cfg.COOLDOWN_BARS > 0 && signalData.signal === lastSignalType && i - lastSignalIndex <= cfg.COOLDOWN_BARS) continue;

    const trade = simulateTrade(candles, i, signalData.signal, cfg);
    trades.push({
      barIndex: i,
      time: new Date(candles[i].time).toISOString(),
      signal: trade.signal,
      entry: trade.entry,
      pctSL: trade.pctSL,
      pctTP: trade.pctTP,
      atrSL: trade.atrSL,
      atrTP: trade.atrTP,
      outcome: trade.outcome,
      exitPrice: trade.exitPrice,
      pnlPct: trade.pnlPct,
      barsHeld: trade.barsHeld,
      signals: { buy: signalData.buyCount, sell: signalData.sellCount },
    });

    lastSignalIndex = i;
    lastSignalType = signalData.signal;
  }

  return trades;
}

function summarize(trades) {
  const total = trades.length;
  const tp = trades.filter(t => t.outcome === "TP").length;
  const sl = trades.filter(t => t.outcome === "SL").length;
  const open = trades.filter(t => t.outcome === "OPEN").length;
  const winRate = total ? (tp / (tp + sl) * 100) || 0 : 0;
  const totalPnl = trades.reduce((sum, t) => sum + t.pnlPct, 0);
  const avgPnl = total ? totalPnl / total : 0;
  const pnlList = trades.map(t => t.pnlPct);
  const maxDD = pnlList.length ? Math.min(...pnlList) : 0;
  const bestTrade = pnlList.length ? Math.max(...pnlList) : 0;
  const buys = trades.filter(t => t.signal === "BUY").length;
  const sells = trades.filter(t => t.signal === "SELL").length;

  return {
    total,
    tp,
    sl,
    open,
    winRate: +winRate.toFixed(1),
    totalPnl: +totalPnl.toFixed(2),
    avgPnl: +avgPnl.toFixed(3),
    maxDD: +maxDD.toFixed(3),
    bestTrade: +bestTrade.toFixed(3),
    buys,
    sells,
  };
}

async function scanParameters() {
  const grid = [];
  const minSignalsList = [2, 3, 4];
  const slList = [0.8, 1.0, 1.2];
  const tpList = [1.4, 1.6, 2.0];
  const cooldownList = [0, 3, 5];
  const trendFilterList = [true, false];
  const trendEmaList = [20, 50, 100];
  const intervals = SCAN_INTERVALS.length ? SCAN_INTERVALS : ["15m", "1h", "4h"];

  for (const interval of intervals) {
    console.log(`📥 ดึงข้อมลจาก Binance (${interval})...`);
    const candles = await strategy.fetchCandles(SYMBOL, interval, CANDLES);
    console.log(`   ได้ ${candles.length} แท่ง`);

    for (const minSignals of minSignalsList) {
      for (const pctSL of slList) {
        for (const pctTP of tpList) {
          for (const cooldown of cooldownList) {
            for (const trendFilter of trendFilterList) {
              for (const trendEma of trendEmaList) {
                const cfg = {
                  ...RUNTIME_CFG,
                  INTERVAL: interval,
                  MIN_SIGNALS_TO_ALERT: minSignals,
                  PCT_SL: pctSL,
                  PCT_TP: pctTP,
                  COOLDOWN_BARS: cooldown,
                  TREND_FILTER_ENABLED: trendFilter,
                  TREND_EMA_PERIOD: trendEma,
                };

                const trades = runBacktest(candles, cfg);
                const summary = summarize(trades);
                grid.push({
                  interval,
                  minSignals,
                  pctSL,
                  pctTP,
                  cooldown,
                  trendFilter,
                  trendEma,
                  ...summary,
                });
              }
            }
          }
        }
      }
    }
  }

  const best = grid.slice().sort((a, b) => {
    if (a.totalPnl !== b.totalPnl) return b.totalPnl - a.totalPnl;
    return b.winRate - a.winRate;
  })[0] || {};

  const result = { meta: { symbol: SYMBOL, intervals: SCAN_INTERVALS, candles: CANDLES, generatedAt: new Date().toISOString() }, best, grid };
  saveJson(CFG.OPTIMIZE_FILE, result);
  console.log(`✅ บันทึกผล scan ลง ${CFG.OPTIMIZE_FILE}`);
  console.log(best);
}

async function main() {
  if (MODE === "scan") {
    await scanParameters();
    return;
  }

  console.log(`📊 Backtest ${SYMBOL} ${INTERVAL} / ${CANDLES} bars`);
  const candles = await strategy.fetchCandles(SYMBOL, INTERVAL, CANDLES);
  const trades = runBacktest(candles, RUNTIME_CFG);
  const summary = summarize(trades);

  saveJson(CFG.RESULT_FILE, {
    meta: {
      symbol: SYMBOL,
      interval: INTERVAL,
      candles: CANDLES,
      exitMode: EXIT_MODE,
      generatedAt: new Date().toISOString(),
    },
    summary,
    trades,
  });
  console.log(JSON.stringify(summary, null, 2));
  console.log(`✅ บันทึกผล backtest ลง ${CFG.RESULT_FILE}`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
