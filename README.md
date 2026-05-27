# 🥇 Gold Signal Bot v2

Gold Signal Bot v2 เป็นโปรเจกต์สำหรับวิเคราะห์สัญญาณทองคำ XAUUSDT ด้วย
RSI, MA Crossover, Bollinger Bands, MACD พร้อม Stop Loss / Take Profit แบบ % และ ATR-based

---

## 📁 โครงสร้างไฟล์

```
e:\Gold/
├── data/
│   ├── signals.json
│   ├── backtest_result.json
│   └── backtest_optimize.json
├── src/
│   ├── bot.js
│   ├── backtest.js
│   ├── config.js
│   ├── utils.js
│   ├── dashboard.js
│   └── strategy.js
├── package.json
├── package-lock.json
├── README.md
└── .env
```

---

## ⚙️ ติดตั้ง

```bash
npm install
```

---

## 🤖 ตั้งค่า Telegram

1. หา **@BotFather** → `/newbot` → รับ Token
2. หา **@userinfobot** → `/start` → รับ Chat ID
3. ตั้งค่าใน `src/bot.js` หรือผ่าน environment:

```js
TELEGRAM_BOT_TOKEN: "<BOT_TOKEN>",
TELEGRAM_CHAT_ID: "<BOT_CHAT_ID>",
```

หรือใช้ CLI:

```bash
node src/bot.js --telegramToken <BOT_TOKEN> --telegramChatId <CHAT_ID>
```

---

## ▶️ วิธีรัน

### 1. รันบอทสัญญาณ

```bash
npm run bot
```

สำหรับการใช้งานที่แนะนำสำหรับเช็คกราฟทุก 1 ชั่วโมง:

```bash
npm run bot:hourly
```

คำสั่งนี้จะรันด้วยค่าเริ่มต้น:
- `--cron "0 * * * *"`
- `--notifyNeutral true`
- `--interval 1h`
- `--candles 200`

บอทจะบันทึกข้อมูลที่ `data/signals.json`

หากต้องการให้บอทส่งแจ้งเตือนเช็คกราฟทุกครั้งที่รันแบบไม่มีสัญญาณ ให้คงค่า `NOTIFY_NEUTRAL=true` (ค่าเริ่มต้น) หรือปิดได้ด้วย `--notifyNeutral false`

### 2. ตัวเลือก CLI ของ bot.js

```bash
node src/bot.js --interval 1h --candles 200 --pctSL 0.8 --pctTP 1.6 --atrPeriod 14 --atrSlMult 1.5 --atrTpMult 3.0 --minSignals 2 --trendFilter false --once
```

ตัวเลือกที่สำคัญ:
- `--symbol`: สัญลักษณ์ เช่น `XAUUSDT`
- `--interval`: timeframe เช่น `1h`, `4h`
- `--candles`: จำนวนแท่งเทียน
- `--pctSL`, `--pctTP`: SL/TP แบบ percent
- `--atrPeriod`, `--atrSlMult`, `--atrTpMult`: SL/TP แบบ ATR
- `--minSignals`: จำนวนสัญญาณขั้นต่ำก่อนส่งแจ้งเตือน
- `--trendFilter`: true/false
- `--once`: รันครั้งเดียวแล้วจบ
- `--cron` หรือ `--schedule`: กำหนด cron schedule
- `--notifyNeutral`: true/false ส่งรายงานเช็คกราฟเมื่อไม่มี signal
- `--noTelegram`: ปิดการส่ง Telegram

ตัวอย่างตั้งเวลาเช็คกราฟทุกๆ 1 ชั่วโมง:

```bash
node src/bot.js --cron "0 * * * *" --notifyNeutral true
```

---

### 3. รัน Backtest

```bash
npm run backtest
```

ตัวอย่างเพิ่มเติม:

```bash
node src/backtest.js --interval 1h --candles 500
node src/backtest.js --interval 4h --candles 300 --minSignals 3 --pctSL 0.8 --pctTP 1.6
node src/backtest.js --scan --scanIntervals 15m,1h,4h --candles 500
```

หรือใช้ npm script ที่เตรียมไว้:

```bash
npm run backtest:4h
npm run backtest:4h:params
npm run backtest:4h:opt
npm run backtest:scan
```

จากผล scan ล่าสุด ค่า parameter ที่แนะนำคือ:
- `--interval 4h`
- `--minSignals 2`
- `--pctSL 1.2`
- `--pctTP 2`
- `--cooldown 0`
- `--trendFilter false`
- `--trendEma 20`

ใช้คำสั่งนี้เพื่อรันตามค่าที่ scan แนะนำ:

```bash
npm run backtest:4h:opt
```


---

### 4. เปิด Dashboard

```bash
npm run dashboard
```

จากนั้นเปิด browser:

```text
http://localhost:3000
```

Dashboard แสดง:
- ผลสรุป Backtest
- ตารางเทรดล่าสุด
- สัญญาณจาก `src/bot.js`
- กราฟสัญญาณและ PnL

---

## 📊 SL/TP ที่คำนวณ

ค่าเริ่มต้นปัจจุบัน:
- `% SL`: 1.0%
- `% TP`: 2.0%
- `ATR SL`: 1.5×ATR
- `ATR TP`: 3.0×ATR

ทุกสัญญาณ BUY/SELL จะมีทั้ง SL/TP แบบ percent และ ATR-based

---

## ✅ สรุปความเปลี่ยนแปลง

- `src/bot.js`: รองรับ CLI args, environment overrides, `--once`, `--noTelegram`
- `src/strategy.js`: ใช้เป็น shared logic ระหว่าง bot/backtest
- `src/dashboard.js`: แสดง backtest stats และสัญญาณแบบ realtime
- `src/backtest.js`: เก็บผลลัพธ์ใน `data/backtest_result.json` และ `data/backtest_optimize.json`

---

## ⚠️ คำเตือน

เครื่องมือนี้เป็นการวิเคราะห์ข้อมูลและไม่ใช่คำแนะนำการลงทุน
