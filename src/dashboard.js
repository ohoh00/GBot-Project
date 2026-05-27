/**
 * Gold Signal Bot — Web Dashboard Server
 * ─────────────────────────────────────────────────
 * Express server เสิร์ฟ dashboard + REST API
 *
 * ติดตั้ง: npm install
 * รัน    : node src/dashboard.js
 * เปิด   : http://localhost:3000
 */

const express = require("express");
const { PATHS } = require("./config");
const { loadJson } = require("./utils");

const app  = express();
const PORT = 3000;
const SIGNALS_FILE  = PATHS.SIGNALS;
const BACKTEST_FILE = PATHS.BACKTEST_RESULT;

// ── API ───────────────────────────────────────────────────────────────────
app.get("/api/signals", (req, res) => {
  res.json(loadJson(SIGNALS_FILE, []));
});

app.get("/api/backtest", (req, res) => {
  res.json(loadJson(BACKTEST_FILE, null));
});

// ── Dashboard HTML ────────────────────────────────────────────────────────
app.get("/", (req, res) => {
  res.send(/* html */`<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>Gold Signal Bot Dashboard</title>
<script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:system-ui,sans-serif;background:#0f1117;color:#e2e8f0;min-height:100vh}
  header{background:#1a1d2e;border-bottom:1px solid #2d3148;padding:1rem 1.5rem;
         display:flex;align-items:center;justify-content:space-between}
  header h1{font-size:1.1rem;font-weight:600;color:#f0c040}
  .live-dot{width:8px;height:8px;border-radius:50%;background:#4ade80;
             animation:blink 1.4s infinite;display:inline-block;margin-right:6px}
  @keyframes blink{0%,100%{opacity:1}50%{opacity:.3}}
  .container{max-width:1200px;margin:0 auto;padding:1.25rem 1rem}
  .grid4{display:grid;grid-template-columns:repeat(4,1fr);gap:.75rem;margin-bottom:1rem}
  .grid2{display:grid;grid-template-columns:1fr 1fr;gap:.75rem;margin-bottom:1rem}
  @media(max-width:768px){.grid4{grid-template-columns:repeat(2,1fr)}.grid2{grid-template-columns:1fr}}
  .card{background:#1a1d2e;border:1px solid #2d3148;border-radius:10px;padding:1rem}
  .card h2{font-size:.75rem;color:#94a3b8;margin-bottom:.4rem;text-transform:uppercase;letter-spacing:.05em}
  .card .big{font-size:1.6rem;font-weight:600}
  .card .sub{font-size:.75rem;color:#64748b;margin-top:.2rem}
  .green{color:#4ade80} .red{color:#f87171} .yellow{color:#facc15} .gray{color:#94a3b8}
  table{width:100%;border-collapse:collapse;font-size:.82rem}
  th{text-align:left;padding:.5rem .75rem;color:#64748b;font-weight:500;
     border-bottom:1px solid #2d3148;background:#141622}
  td{padding:.55rem .75rem;border-bottom:1px solid #1e2236}
  tr:hover td{background:#1e2236}
  .badge{display:inline-block;padding:2px 10px;border-radius:20px;font-size:.72rem;font-weight:600}
  .badge-buy{background:#14532d;color:#4ade80}
  .badge-sell{background:#450a0a;color:#f87171}
  .badge-neutral{background:#1e293b;color:#94a3b8}
  .badge-tp{background:#14532d;color:#4ade80}
  .badge-sl{background:#450a0a;color:#f87171}
  .tab-bar{display:flex;gap:.5rem;margin-bottom:1rem}
  .tab{padding:.45rem 1rem;border-radius:6px;cursor:pointer;font-size:.85rem;
       background:#1a1d2e;border:1px solid #2d3148;color:#94a3b8;transition:.15s}
  .tab.active{background:#f0c040;color:#0f1117;border-color:#f0c040;font-weight:600}
  #view-signals,#view-backtest{display:none}
  canvas{max-height:260px}
  .refresh-btn{padding:.35rem .85rem;border-radius:6px;background:#2d3148;border:none;
               color:#e2e8f0;cursor:pointer;font-size:.8rem}
  .refresh-btn:hover{background:#3d4168}
  .empty{color:#4b5563;text-align:center;padding:2rem;font-size:.9rem}
  .sltp-group{font-size:.78rem;line-height:1.6}
</style>
</head>
<body>
<header>
  <div><span class="live-dot"></span><h1 style="display:inline">🥇 Gold Signal Bot Dashboard</h1></div>
  <div style="display:flex;align-items:center;gap:.75rem">
    <span id="last-update" style="font-size:.75rem;color:#64748b"></span>
    <button class="refresh-btn" onclick="loadAll()">⟳ รีเฟรช</button>
  </div>
</header>

<div class="container">
  <!-- KPI Cards -->
  <div class="grid4" id="kpi-cards">
    <div class="card"><h2>ราคาล่าสุด</h2><div class="big yellow" id="k-price">—</div><div class="sub" id="k-change">—</div></div>
    <div class="card"><h2>สัญญาณล่าสุด</h2><div class="big" id="k-signal">—</div><div class="sub" id="k-conf">—</div></div>
    <div class="card"><h2>สัญญาณวันนี้</h2><div class="big" id="k-today">—</div><div class="sub" id="k-today-sub">—</div></div>
    <div class="card"><h2>Win Rate (Backtest)</h2><div class="big green" id="k-winrate">—</div><div class="sub" id="k-wr-sub">—</div></div>
  </div>

  <!-- Tabs -->
  <div class="tab-bar">
    <div class="tab active" onclick="switchTab('signals')">📡 สัญญาณล่าสุด</div>
    <div class="tab" onclick="switchTab('backtest')">📊 ผล Backtest</div>
  </div>

  <!-- Signals View -->
  <div id="view-signals">
    <div class="grid2">
      <div class="card"><h2>แนวโน้มสัญญาณ (20 ล่าสุด)</h2><canvas id="chart-signals"></canvas></div>
      <div class="card"><h2>SL/TP ล่าสุด</h2><div id="sltp-display" class="sltp-group gray">รอสัญญาณ BUY/SELL...</div></div>
    </div>
    <div class="card">
      <h2 style="margin-bottom:.75rem">ประวัติสัญญาณ</h2>
      <div style="overflow-x:auto">
        <table id="signal-table">
          <thead><tr><th>เวลา</th><th>ราคา</th><th>สัญญาณ</th><th>ความเชื่อมั่น</th><th>RSI</th><th>SL (%)</th><th>TP (%)</th><th>SL (ATR)</th><th>TP (ATR)</th></tr></thead>
          <tbody id="signal-body"><tr><td colspan="9" class="empty">กำลังโหลด...</td></tr></tbody>
        </table>
      </div>
    </div>
  </div>

  <!-- Backtest View -->
  <div id="view-backtest">
    <div class="grid4" id="bt-kpis"></div>
    <div class="grid2">
      <div class="card"><h2>PnL รายเทรด (%)</h2><canvas id="chart-pnl"></canvas></div>
      <div class="card"><h2>Cumulative PnL (%)</h2><canvas id="chart-cum"></canvas></div>
    </div>
    <div class="card">
      <h2 style="margin-bottom:.75rem">รายการเทรด (50 ล่าสุด)</h2>
      <div style="overflow-x:auto">
        <table>
          <thead><tr><th>เวลา</th><th>สัญญาณ</th><th>Entry</th><th>SL%</th><th>TP%</th><th>ผลลัพธ์</th><th>PnL%</th></tr></thead>
          <tbody id="bt-body"><tr><td colspan="7" class="empty">ยังไม่มีข้อมูล — รัน backtest.js ก่อน</td></tr></tbody>
        </table>
      </div>
    </div>
  </div>
</div>

<script>
let signalChart=null, pnlChart=null, cumChart=null;
let activeTab="signals";

function switchTab(tab){
  activeTab=tab;
  document.querySelectorAll(".tab").forEach((t,i)=>{
    t.classList.toggle("active",[...document.querySelectorAll(".tab")].indexOf(t)===["signals","backtest"].indexOf(tab));
  });
  document.querySelectorAll(".tab").forEach(t=>{
    t.classList.toggle("active", t.textContent.includes(tab==="signals"?"สัญญาณ":"Backtest"));
  });
  document.getElementById("view-signals").style.display  = tab==="signals"  ?"block":"none";
  document.getElementById("view-backtest").style.display = tab==="backtest" ?"block":"none";
}

function fmtTime(iso){
  return new Date(iso).toLocaleString("th-TH",{timeZone:"Asia/Bangkok",
    month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"});
}

function badgeSig(s){
  const cls=s==="BUY"?"badge-buy":s==="SELL"?"badge-sell":"badge-neutral";
  return \`<span class="badge \${cls}">\${s}</span>\`;
}

function badgeOutcome(o){
  const cls=o==="TP"?"badge-tp":o==="SL"?"badge-sl":"badge-neutral";
  return \`<span class="badge \${cls}">\${o}</span>\`;
}

async function loadSignals(){
  const res=await fetch("/api/signals");
  const data=await res.json();
  if(!data.length){ document.getElementById("signal-body").innerHTML='<tr><td colspan="9" class="empty">ยังไม่มีสัญญาณ — รัน bot.js ก่อน</td></tr>'; return; }

  // KPI
  const latest=data[0];
  const price=latest.current;
  const chg=latest.changePct;
  document.getElementById("k-price").textContent="$"+price.toFixed(2);
  document.getElementById("k-change").textContent=(chg>=0?"+":"")+chg.toFixed(2)+"%";
  document.getElementById("k-signal").innerHTML=badgeSig(latest.overallSignal);
  document.getElementById("k-signal").querySelector(".badge").style.fontSize="1rem";
  document.getElementById("k-conf").textContent="ความเชื่อมั่น "+latest.confidence+"%";

  const today=new Date().toDateString();
  const todayCount=data.filter(d=>new Date(d.timestamp).toDateString()===today).length;
  document.getElementById("k-today").textContent=todayCount;
  document.getElementById("k-today-sub").textContent="สัญญาณในวันนี้";
  document.getElementById("last-update").textContent="อัปเดต "+fmtTime(latest.timestamp);

  // SL/TP panel
  const s=latest.sltp;
  if(s && latest.overallSignal!=="NEUTRAL"){
    document.getElementById("sltp-display").innerHTML=\`
      <div style="margin-bottom:.5rem"><b style="color:#f0c040">Entry: $\${latest.current.toFixed(2)} — \${latest.overallSignal}</b></div>
      <div><span style="color:#94a3b8">% Based</span></div>
      <div class="red">🛑 SL: $\${s.pctSL?.toFixed(2)}</div>
      <div class="green">🎯 TP: $\${s.pctTP?.toFixed(2)}</div>
      \${s.atrSL?(\`<div style="margin-top:.5rem"><span style="color:#94a3b8">ATR Based (ATR=\${s.atr?.toFixed(2)})</span></div>
      <div class="red">🛑 SL: $\${s.atrSL?.toFixed(2)}</div>
      <div class="green">🎯 TP: $\${s.atrTP?.toFixed(2)}</div>\`):""}
    \`;
  }

  // Chart
  const recent=data.slice(0,20).reverse();
  const labels=recent.map(d=>fmtTime(d.timestamp));
  const vals=recent.map(d=>d.overallSignal==="BUY"?1:d.overallSignal==="SELL"?-1:0);
  const colors=vals.map(v=>v===1?"#4ade80":v===-1?"#f87171":"#64748b");
  if(signalChart) signalChart.destroy();
  signalChart=new Chart(document.getElementById("chart-signals").getContext("2d"),{
    type:"bar",
    data:{labels,datasets:[{label:"สัญญาณ",data:vals,backgroundColor:colors,borderRadius:4}]},
    options:{responsive:true,plugins:{legend:{display:false}},
      scales:{y:{ticks:{callback:v=>v===1?"BUY":v===-1?"SELL":"—"},min:-1.5,max:1.5},
              x:{ticks:{maxTicksLimit:8,font:{size:10}}}}}
  });

  // Table
  const rows=data.slice(0,50).map(d=>{
    const rsiInd=d.indicators?.find(i=>i.name.startsWith("RSI"));
    const sl=d.sltp;
    return \`<tr>
      <td>\${fmtTime(d.timestamp)}</td>
      <td>$\${d.current?.toFixed(2)}</td>
      <td>\${badgeSig(d.overallSignal)}</td>
      <td>\${d.confidence}%</td>
      <td>\${rsiInd?rsiInd.value.toFixed(1):"—"}</td>
      <td class="red">\${sl?("$"+sl.pctSL?.toFixed(2)):"—"}</td>
      <td class="green">\${sl?("$"+sl.pctTP?.toFixed(2)):"—"}</td>
      <td class="red">\${sl?.atrSL?("$"+sl.atrSL?.toFixed(2)):"—"}</td>
      <td class="green">\${sl?.atrTP?("$"+sl.atrTP?.toFixed(2)):"—"}</td>
    </tr>\`;
  }).join("");
  document.getElementById("signal-body").innerHTML=rows;
}

async function loadBacktest(){
  const res=await fetch("/api/backtest");
  const data=await res.json();
  if(!data){ document.getElementById("bt-body").innerHTML='<tr><td colspan="7" class="empty">ยังไม่มีข้อมูล — รัน: npm run backtest</td></tr>'; return; }

  const s=data.summary;
  document.getElementById("k-winrate").textContent=(s.winRate||0)+"%";
  document.getElementById("k-wr-sub").textContent=\`TP \${s.tp} / SL \${s.sl} จาก \${s.total} เทรด\`;

  document.getElementById("bt-kpis").innerHTML=\`
    <div class="card"><h2>เทรดทั้งหมด</h2><div class="big yellow">\${s.total}</div></div>
    <div class="card"><h2>PnL รวม</h2><div class="big \${s.totalPnl>=0?"green":"red"}">\${s.totalPnl>=0?"+":""}\${s.totalPnl}%</div></div>
    <div class="card"><h2>Max Drawdown</h2><div class="big red">\${s.maxDD}%</div></div>
    <div class="card"><h2>Best Trade</h2><div class="big green">+\${s.bestTrade}%</div></div>
  \`;

  const trades=data.trades||[];
  // PnL chart
  const pnlVals=trades.map(t=>t.pnlPct);
  const pnlColors=pnlVals.map(v=>v>=0?"#4ade8088":"#f8717188");
  if(pnlChart) pnlChart.destroy();
  pnlChart=new Chart(document.getElementById("chart-pnl").getContext("2d"),{
    type:"bar",
    data:{labels:trades.map((_,i)=>i+1),datasets:[{label:"PnL%",data:pnlVals,backgroundColor:pnlColors,borderRadius:2}]},
    options:{responsive:true,plugins:{legend:{display:false}},scales:{x:{ticks:{maxTicksLimit:10}}}}
  });

  // Cumulative
  let cum=0;
  const cumVals=trades.map(t=>{ cum+=t.pnlPct; return +cum.toFixed(3); });
  if(cumChart) cumChart.destroy();
  cumChart=new Chart(document.getElementById("chart-cum").getContext("2d"),{
    type:"line",
    data:{labels:trades.map((_,i)=>i+1),datasets:[{label:"Cumulative%",data:cumVals,
      borderColor:"#f0c040",borderWidth:2,pointRadius:0,fill:true,
      backgroundColor:"rgba(240,192,64,.1)"}]},
    options:{responsive:true,plugins:{legend:{display:false}},scales:{x:{ticks:{maxTicksLimit:10}}}}
  });

  // Table
  const rows=trades.slice(-50).reverse().map(t=>\`<tr>
    <td>\${new Date(t.time).toLocaleString("th-TH",{timeZone:"Asia/Bangkok",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"})}</td>
    <td>\${badgeSig(t.signal)}</td>
    <td>$\${t.entry}</td>
    <td class="red">$\${t.pctSL}</td>
    <td class="green">$\${t.pctTP}</td>
    <td>\${badgeOutcome(t.outcome)}</td>
    <td class="\${t.pnlPct>=0?"green":"red"}">\${t.pnlPct>=0?"+":""}\${t.pnlPct}%</td>
  </tr>\`).join("");
  document.getElementById("bt-body").innerHTML=rows;
}

async function loadAll(){
  await Promise.all([loadSignals(), loadBacktest()]);
}

switchTab("signals");
loadAll();
setInterval(loadSignals, 60000);  // รีเฟรชสัญญาณทุก 1 นาที
</script>
</body>
</html>`);
});

app.listen(PORT, () => {
  console.log("═══════════════════════════════════════");
  console.log("  Gold Bot Dashboard");
  console.log(`  เปิดที่ → http://localhost:${PORT}`);
  console.log("═══════════════════════════════════════");
});
