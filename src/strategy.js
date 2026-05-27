const path = require("path");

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

  LOG_FILE: path.join(__dirname, "..", "data", "signals.json"),
  MAX_LOG: 200,
};

const fmt = (n, d = 2) => Number(n).toFixed(d);
const nowTH = () => new Date().toLocaleString("th-TH", { timeZone: "Asia/Bangkok" });
const nowISO = () => new Date().toISOString();

async function fetchCandles(symbol, interval, limit) {
  const url = `https://fapi.binance.com/fapi/v1/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Binance HTTP ${res.status}`);
  return (await res.json()).map((k) => ({
    time: k[0],
    open: +k[1],
    high: +k[2],
    low: +k[3],
    close: +k[4],
    volume: +k[5],
  }));
}

function calcRSI(closes, p = 14) {
  if (closes.length < p + 1) return null;
  let g = 0;
  let l = 0;
  for (let i = closes.length - p; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    d > 0 ? (g += d) : (l += -d);
  }
  const avgG = g / p;
  const avgL = l / p;
  return avgL === 0 ? 100 : 100 - 100 / (1 + avgG / avgL);
}

function calcSMA(arr, p) {
  if (arr.length < p) return null;
  return arr.slice(-p).reduce((a, b) => a + b, 0) / p;
}

function calcEMA(arr, p) {
  if (arr.length < p) return null;
  const k = 2 / (p + 1);
  let ema = arr.slice(0, p).reduce((a, b) => a + b, 0) / p;
  for (let i = p; i < arr.length; i++) ema = arr[i] * k + ema * (1 - k);
  return ema;
}

function calcBB(closes, p = 20, mult = 2) {
  if (closes.length < p) return null;
  const window = closes.slice(-p);
  const mid = window.reduce((a, b) => a + b, 0) / p;
  const std = Math.sqrt(window.reduce((a, b) => a + (b - mid) ** 2, 0) / p);
  return { upper: mid + mult * std, mid, lower: mid - mult * std };
}

function calcMACD(closes, fast = 12, slow = 26, sig = 9) {
  if (closes.length < slow + sig) return null;
  const macdArr = [];
  for (let i = slow - 1; i < closes.length; i++) {
    const ef = calcEMA(closes.slice(0, i + 1), fast);
    const es = calcEMA(closes.slice(0, i + 1), slow);
    if (ef !== null && es !== null) macdArr.push(ef - es);
  }
  const macdLine = macdArr.at(-1);
  const signalLine = calcEMA(macdArr, sig);
  return { macdLine, signalLine, histogram: macdLine - (signalLine ?? 0) };
}

function calcATR(candles, p = 14) {
  if (candles.length < p + 1) return null;
  const trList = candles.slice(1).map((c, i) => {
    const prevClose = candles[i].close;
    return Math.max(
      c.high - c.low,
      Math.abs(c.high - prevClose),
      Math.abs(c.low - prevClose)
    );
  });
  return trList.slice(-p).reduce((a, b) => a + b, 0) / p;
}

function calcSLTP(price, signal, atr, cfg = DEFAULT_CONFIG) {
  const dir = signal === "BUY" ? 1 : -1;
  const pctSL = price - dir * price * (cfg.PCT_SL / 100);
  const pctTP = price + dir * price * (cfg.PCT_TP / 100);
  const atrSL = atr ? price - dir * atr * cfg.ATR_SL_MULT : null;
  const atrTP = atr ? price + dir * atr * cfg.ATR_TP_MULT : null;
  return { pctSL, pctTP, atrSL, atrTP, atr };
}

function buildIndicators(closes, cfg = DEFAULT_CONFIG) {
  const indicators = [];
  let buyCount = 0;
  let sellCount = 0;

  const current = closes.at(-1);
  const rsi = calcRSI(closes, 14);
  if (rsi !== null) {
    let sig = "NEUTRAL";
    let note = `${fmt(rsi, 1)} — โซนกลาง`;
    if (rsi < cfg.RSI_OVERSOLD) {
      sig = "BUY";
      note = `Oversold ${fmt(rsi, 1)}`;
      buyCount++;
    }
    if (rsi > cfg.RSI_OVERBOUGHT) {
      sig = "SELL";
      note = `Overbought ${fmt(rsi, 1)}`;
      sellCount++;
    }
    indicators.push({ name: "RSI(14)", signal: sig, note, value: +fmt(rsi, 2) });
  }

  const ma9 = calcSMA(closes, 9);
  const ma21 = calcSMA(closes, 21);
  if (ma9 !== null && ma21 !== null) {
    const diff = ma9 - ma21;
    let sig = "NEUTRAL";
    let note = `ห่าง ${fmt(Math.abs(diff), 2)}`;
    if (diff > 0.5) {
      sig = "BUY";
      note = `MA9 ${fmt(ma9)} > MA21 ${fmt(ma21)}`;
      buyCount++;
    }
    if (diff < -0.5) {
      sig = "SELL";
      note = `MA9 ${fmt(ma9)} < MA21 ${fmt(ma21)}`;
      sellCount++;
    }
    indicators.push({ name: "MA(9/21)", signal: sig, note, value: +fmt(ma9, 2) });
  }

  const bb = calcBB(closes, 20, 2);
  if (bb) {
    const pct = +((current - bb.lower) / (bb.upper - bb.lower) * 100).toFixed(0);
    let sig = "NEUTRAL";
    let note = `${pct}% ใน Band`;
    if (current <= bb.lower) {
      sig = "BUY";
      note = `ชนแถบล่าง ${fmt(bb.lower)}`;
      buyCount++;
    }
    if (current >= bb.upper) {
      sig = "SELL";
      note = `ชนแถบบน  ${fmt(bb.upper)}`;
      sellCount++;
    }
    indicators.push({ name: "BB(20,2)", signal: sig, note, value: pct });
  }

  const macd = calcMACD(closes);
  if (macd) {
    let sig = "NEUTRAL";
    let note = `Hist ${fmt(macd.histogram, 3)}`;
    if (macd.histogram > 0 && macd.macdLine > 0) {
      sig = "BUY";
      note = `MACD ${fmt(macd.macdLine, 3)} ↑`;
      buyCount++;
    }
    if (macd.histogram < 0 && macd.macdLine < 0) {
      sig = "SELL";
      note = `MACD ${fmt(macd.macdLine, 3)} ↓`;
      sellCount++;
    }
    indicators.push({ name: "MACD(12,26,9)", signal: sig, note, value: +fmt(macd.macdLine, 4) });
  }

  const longEma = calcEMA(closes, cfg.TREND_EMA_PERIOD);
  if (longEma !== null) {
    const trendSignal = current > longEma ? "BUY" : current < longEma ? "SELL" : "NEUTRAL";
    indicators.push({
      name: `EMA(${cfg.TREND_EMA_PERIOD})`,
      signal: trendSignal,
      note: `Trend ${trendSignal} @ ${fmt(longEma)}`,
      value: +fmt(longEma, 2),
    });
  }

  return { indicators, buyCount, sellCount, longEma, rsi, macd };
}

function getSignal(closes, cfg = DEFAULT_CONFIG) {
  const current = closes.at(-1);
  const { indicators, buyCount, sellCount, longEma } = buildIndicators(closes, cfg);
  let signal = "NEUTRAL";

  if (buyCount >= cfg.MIN_SIGNALS_TO_ALERT) signal = "BUY";
  if (sellCount >= cfg.MIN_SIGNALS_TO_ALERT) signal = "SELL";

  if (cfg.TREND_FILTER_ENABLED && longEma !== null && signal !== "NEUTRAL") {
    if (signal === "BUY" && current < longEma) signal = "NEUTRAL";
    if (signal === "SELL" && current > longEma) signal = "NEUTRAL";
  }

  return { signal, indicators, buyCount, sellCount, longEma };
}

function analyze(candles, cfg = DEFAULT_CONFIG) {
  const closes = candles.map((c) => c.close);
  const current = closes.at(-1);
  const prev = closes.at(-2) ?? current;
  const change = current - prev;
  const changePct = prev ? (change / prev) * 100 : 0;
  const signalData = getSignal(closes, cfg);
  const confidence = Math.round(
    Math.max(signalData.buyCount, signalData.sellCount) /
      Math.max(1, signalData.indicators.length) *
      100
  );
  const atr = calcATR(candles, cfg.ATR_PERIOD);
  const sltp = signalData.signal !== "NEUTRAL" ? calcSLTP(current, signalData.signal, atr, cfg) : null;

  return {
    timestamp: nowISO(),
    timestampTH: nowTH(),
    symbol: cfg.SYMBOL,
    interval: cfg.INTERVAL,
    current,
    change,
    changePct,
    indicators: signalData.indicators,
    buyCount: signalData.buyCount,
    sellCount: signalData.sellCount,
    overallSignal: signalData.signal,
    confidence,
    longEma: signalData.longEma,
    atr,
    sltp,
  };
}

module.exports = {
  DEFAULT_CONFIG,
  fmt,
  nowTH,
  nowISO,
  fetchCandles,
  calcRSI,
  calcSMA,
  calcEMA,
  calcBB,
  calcMACD,
  calcATR,
  calcSLTP,
  buildIndicators,
  getSignal,
  analyze,
};
