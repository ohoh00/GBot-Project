const path = require("path");

const ROOT_DIR = path.join(__dirname, "..");
const DATA_DIR = path.join(ROOT_DIR, "data");

const PATHS = {
  SIGNALS: path.join(DATA_DIR, "signals.json"),
  BACKTEST_RESULT: path.join(DATA_DIR, "backtest_result.json"),
  BACKTEST_OPTIMIZE: path.join(DATA_DIR, "backtest_optimize.json"),
};

const DEFAULT_CONFIG = {
  SYMBOL: "XAUUSDT",
  INTERVAL: "4h",
  CANDLES: 150,

  PCT_SL: 1.0,
  PCT_TP: 2.0,

  ATR_PERIOD: 14,
  ATR_SL_MULT: 1.5,
  ATR_TP_MULT: 3.0,

  RSI_OVERSOLD: 30,
  RSI_OVERBOUGHT: 70,
  MIN_SIGNALS_TO_ALERT: 2,

  TREND_FILTER_ENABLED: false,
  TREND_EMA_PERIOD: 20,

  MAX_HOLD_BARS: 20,
  COOLDOWN_BARS: 0,

  CRON_SCHEDULE: "0 * * * *",

  LOG_FILE: PATHS.SIGNALS,
  MAX_LOG: 200,
};

module.exports = {
  ROOT_DIR,
  DATA_DIR,
  PATHS,
  DEFAULT_CONFIG,
};
