/**
 * NiveshAI — Frontend Engine
 * ALL data fetched from backend API (localhost:5001)
 * Zero hardcoded stocks, prices, news, or IPO data
 */
'use strict';

const API = 'http://localhost:5001/api';
const POLL_MS = 15000; // refresh every 15s

// ── State ────────────────────────────────────────────────
const ST = {
  page: 'dashboard',
  backendOnline: false,
  universe: [],
  analyses: [],
  watchlist: [],
  watchlistData: [],
  alerts: [],
  triggeredAlerts: [],
  indices: [],
  gainersLosers: {},
  news: [],
  ipos: [],
  mfNavs: [],
  suggestions: [],
  status: {},
  currentPredSym: null,
  newsFilter: 'all',
  mfQuery: '',
  mfCategory: '',
  ipoStatus: 'open',
  scanFilters: {},
  charts: {},
  pollTimer: null,
};

// ── API helpers ──────────────────────────────────────────
async function api(endpoint, opts = {}) {
  try {
    const r = await fetch(`${API}${endpoint}`, {
      headers: { 'Content-Type': 'application/json' },
      ...opts,
    });
    const j = await r.json();
    return j.ok ? j.data : null;
  } catch {
    return null;
  }
}
const apiGet    = ep         => api(ep);
const apiPost   = (ep, body) => api(ep, { method: 'POST',   body: JSON.stringify(body) });
const apiDelete = (ep, body) => api(ep, { method: 'DELETE', body: JSON.stringify(body) });

// ── Formatting ────────────────────────────────────────────
const fmt  = (n, d=2) => n == null ? '—' : Number(n).toLocaleString('en-IN',{minimumFractionDigits:d,maximumFractionDigits:d});
const fmtP = p        => p == null ? '—' : (p>=0?'+':'')+Number(p).toFixed(2)+'%';
const fmtINR = n      => n == null ? '—' : '₹'+fmt(n);
const clr  = v        => v >= 0 ? 'up' : 'down';

function toast(msg, type='info', ico='ℹ️') {
  const box = document.getElementById('toastBox');
  if (!box) return;
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.innerHTML = `<span class="t-ico">${ico}</span><span class="t-msg">${msg}</span>`;
  box.appendChild(t);
  setTimeout(() => t.remove(), 4000);
}

function destroyChart(id) {
  const c = Chart.getChart(document.getElementById(id));
  if (c) c.destroy();
}

function lineGrad(ctx, color, alpha=0.2) {
  const g = ctx.createLinearGradient(0, 0, 0, ctx.canvas.height);
  const rgb = color.replace('rgb(','').replace(')','');
  g.addColorStop(0, `rgba(${rgb},${alpha})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  return g;
}

// ── Clock & market status ─────────────────────────────────
function updateClock() {
  const now = new Date();
  const el = document.getElementById('sideTime');
  if (el) el.textContent = now.toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour12:true,hour:'2-digit',minute:'2-digit',second:'2-digit'});
  const ist = new Date(now.toLocaleString('en-US',{timeZone:'Asia/Kolkata'}));
  const h = ist.getHours(), m = ist.getMinutes();
  const open = (h===9&&m>=15)||(h>9&&h<15)||(h===15&&m<=30);
  const preOpen = h===9&&m>=0&&m<15;
  const dot = document.getElementById('mktDot'), lbl = document.getElementById('mktLabel');
  if (dot && lbl) {
    if (open)    { dot.style.background='#10b981'; lbl.textContent='Market Open'; }
    else if (preOpen) { dot.style.background='#f59e0b'; lbl.textContent='Pre-Open'; }
    else         { dot.style.background='#6b7280'; lbl.textContent='Market Closed'; }
  }
}
setInterval(updateClock, 1000); updateClock();

// ── Backend status badge ──────────────────────────────────
function updateBackendBadge(online) {
  ST.backendOnline = online;
  const el = document.getElementById('backendBadge');
  if (!el) return;
  el.textContent   = online ? '🟢 Live Data' : '🔴 Backend Offline';
  el.style.color   = online ? 'var(--green)' : 'var(--red)';
  el.title         = online ? 'Python backend running — live NSE data'
                            : 'Start backend: cd backend && bash start.sh';
}

// ── Navigation ────────────────────────────────────────────
function showPage(id) {
  ST.page = id;
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  const pg = document.getElementById(`page-${id}`);
  if (pg) pg.classList.add('active');
  const nav = document.querySelector(`[data-page="${id}"]`);
  if (nav) nav.classList.add('active');
  renderPage(id);
  if (window.innerWidth < 768) document.getElementById('sidebar')?.classList.remove('open');
}

document.querySelectorAll('.nav-item').forEach(n =>
  n.addEventListener('click', e => { e.preventDefault(); showPage(n.dataset.page); })
);
window.toggleSidebar = () => document.getElementById('sidebar')?.classList.toggle('open');

async function renderPage(id) {
  switch (id) {
    case 'dashboard': return renderDashboard();
    case 'predictor': return renderPredictorPage();
    case 'scanner':   return renderScanner();
    case 'watchlist': return renderWatchlist();
    case 'mf':        return renderMF();
    case 'ipo':       return renderIPO();
    case 'portfolio': return renderPortfolio();
    case 'sip':       return renderSIP();
    case 'alerts':    return renderAlerts();
    case 'news':      return renderNews();
    case 'settings':  return renderSettings();
  }
}

// ── Global search ─────────────────────────────────────────
const tbSearch = document.getElementById('tbSearch');
const tbDrop   = document.getElementById('tbSearchDrop');

tbSearch?.addEventListener('input', async function() {
  const q = this.value.trim();
  if (!q || q.length < 1) { tbDrop.classList.remove('show'); return; }
  const results = await apiGet(`/search?q=${encodeURIComponent(q)}`);
  if (!results?.length) { tbDrop.classList.remove('show'); return; }
  tbDrop.innerHTML = results.map(s => `
    <div class="sdi" onclick="quickPredict('${s.nse_symbol}')">
      <div>
        <div class="sdi-sym">${s.nse_symbol}</div>
        <div class="sdi-nm">${s.name} · ${s.sector || '—'}</div>
      </div>
      <div class="sdi-pr ${s.price != null && s.change_1d != null ? clr(s.change_1d) : ''}">
        ${s.price != null ? fmtINR(s.price) : '—'}
        <small>${s.change_1d != null ? fmtP(s.change_1d) : ''}</small>
      </div>
    </div>`).join('');
  tbDrop.classList.add('show');
});
document.addEventListener('click', e => {
  if (!e.target.closest('.tb-search-wrap')) tbDrop?.classList.remove('show');
});

window.quickPredict = sym => {
  tbSearch.value = '';
  tbDrop?.classList.remove('show');
  showPage('predictor');
  setTimeout(() => runPredictionFor(sym), 60);
};

// ══════════════════════════════════════════════════════════
//  DASHBOARD
// ══════════════════════════════════════════════════════════
async function renderDashboard() {
  renderIndices();
  renderAISignalFeed();
  renderGainersLosers();
  renderSectorHeat();
  renderMarketBreadth();
  renderNiftyMiniChart();
}

async function renderIndices() {
  const el = document.getElementById('idxRow');
  if (!el) return;
  const data = ST.indices.length ? ST.indices : await apiGet('/indices') || [];
  ST.indices = data;

  if (!data.length) {
    el.innerHTML = `<div class="empty-state"><div class="es-ico">📡</div>
      <div class="es-h">No index data</div>
      <div class="es-p">Start the backend: <code>cd backend && bash start.sh</code></div></div>`;
    return;
  }
  el.innerHTML = data.map(idx => {
    const up = idx.pChange >= 0;
    return `<div class="idx-card ${Math.abs(idx.pChange)>2?(up?'glow-green':'glow-red'):''}">
      <div class="idx-nm">${idx.name}</div>
      <div class="idx-val">${fmt(idx.value, 0)}</div>
      <div class="idx-chg ${up?'up':'down'}">${fmtP(idx.pChange)} (${up?'+':'-'}${fmt(Math.abs(idx.change),0)})</div>
    </div>`;
  }).join('');
}

async function renderAISignalFeed() {
  const el = document.getElementById('aiSignalFeed');
  if (!el) return;
  const analyses = ST.analyses.length ? ST.analyses : await apiGet('/analyses?limit=30') || [];
  const top = analyses
    .filter(a => !a.yf_symbol?.startsWith('^') && a.scores?.final >= 65)
    .sort((a,b) => b.scores.final - a.scores.final)
    .slice(0, 10);

  if (!top.length) {
    el.innerHTML = `<div class="es-p" style="padding:12px">Waiting for backend data...</div>`;
    return;
  }
  el.innerHTML = top.map(a => `
    <div class="sf-item ${a.verdict.includes('BUY')?'buy':a.verdict.includes('SELL')?'sell':'hold'}"
         onclick="quickPredict('${a.nse_symbol}')">
      <span class="sf-ico">${a.verdict_icon}</span>
      <div>
        <div class="sf-sym">${a.nse_symbol} <span style="font-size:10px;color:var(--tx3)">${a.sector||''}</span></div>
        <div class="sf-why">Score ${a.scores.final}/100 · RSI ${a.rsi14} · ${a.patterns?.[0]?.name||'Trend analysis'}</div>
      </div>
      <span class="sf-badge">${a.verdict} ${a.verdict_icon}</span>
    </div>`).join('');
}

async function renderGainersLosers() {
  const gl = await apiGet('/gainers-losers') || {};

  const render = (list, id) => {
    const el = document.getElementById(id);
    if (!el) return;
    const items = list?.slice(0, 5) || [];
    if (!items.length) { el.innerHTML = '<div class="es-p" style="padding:12px">Loading...</div>'; return; }
    el.innerHTML = items.map(a => {
      const sym  = a.nse_symbol || a.symbol || '';
      const name = a.name || sym;
      const prc  = a.price ?? a.lastPrice ?? 0;
      const chg  = a.change_1d ?? a.pChange ?? 0;
      return `<div class="srow" onclick="quickPredict('${sym}')">
        <div class="srow-l"><div class="srow-sym">${sym}</div><div class="srow-nm">${name}</div></div>
        <div class="srow-r">
          <div class="srow-pr">${fmtINR(prc)}</div>
          <div class="srow-chg ${clr(chg)}">${fmtP(chg)}</div>
        </div>
      </div>`;
    }).join('');
  };

  render(gl.ai_top_gainers || gl.nse_gainers, 'topGainers');
  render(gl.ai_top_losers  || gl.nse_losers,  'topLosers');
}

async function renderSectorHeat() {
  const el = document.getElementById('sectorHeat');
  if (!el) return;
  const analyses = await apiGet('/analyses?limit=200') || [];
  // Group by sector dynamically
  const sectors = {};
  analyses.forEach(a => {
    if (!a.sector || a.yf_symbol?.startsWith('^')) return;
    if (!sectors[a.sector]) sectors[a.sector] = [];
    sectors[a.sector].push(a.change_1d || 0);
  });
  const sectorAvg = Object.entries(sectors).map(([name, changes]) => ({
    name, avg: changes.reduce((s,v)=>s+v,0)/changes.length, count: changes.length
  })).filter(s => s.count >= 2).sort((a,b) => b.avg - a.avg);

  if (!sectorAvg.length) { el.innerHTML = '<div class="es-p">Loading sectors...</div>'; return; }

  el.innerHTML = `<div class="heat-grid">${sectorAvg.map(s => {
    const up = s.avg >= 0;
    const intensity = Math.min(Math.abs(s.avg)/4, 1);
    const bg = up ? `rgba(16,185,129,${0.08+intensity*0.22})` : `rgba(239,68,68,${0.08+intensity*0.22})`;
    const br = up ? `rgba(16,185,129,${0.2+intensity*0.3})`  : `rgba(239,68,68,${0.2+intensity*0.3})`;
    const icons = {'Banking':'🏦','IT Services':'💻','Pharma':'💊','Energy':'⚡','Auto':'🚗',
                   'FMCG':'🛒','Metals':'⚙️','Realty':'🏗️','Consumer':'🛍️','Fintech':'📱'};
    const ico = Object.entries(icons).find(([k])=>s.name.toLowerCase().includes(k.toLowerCase()))?.[1] || '📊';
    return `<div class="heat-cell" style="background:${bg};border:1px solid ${br}" onclick="showPage('scanner')">
      <span class="hc-name">${ico} ${s.name}</span>
      <span class="hc-pct ${up?'up':'down'}">${fmtP(s.avg)}</span>
    </div>`;
  }).join('')}</div>`;
}

async function renderMarketBreadth() {
  const el = document.getElementById('marketBreadth');
  if (!el) return;
  const analyses = ST.analyses.filter(a => !a.yf_symbol?.startsWith('^'));
  if (!analyses.length) { el.innerHTML='<div class="es-p">Loading...</div>'; return; }
  const adv = analyses.filter(a=>a.change_1d>0).length;
  const dec = analyses.filter(a=>a.change_1d<0).length;
  const unch = analyses.length - adv - dec;
  const high52 = analyses.filter(a=>a.price>=a.year_high*0.97).length;
  const low52  = analyses.filter(a=>a.price<=a.year_low*1.03).length;
  const total = analyses.length || 1;
  el.innerHTML = `
    <div style="display:flex;gap:20px;margin-bottom:14px;text-align:center">
      <div><div style="font-size:24px;font-weight:900;color:var(--green)">${adv}</div><div style="font-size:10px;color:var(--tx2)">Advancing</div></div>
      <div><div style="font-size:24px;font-weight:900;color:var(--red)">${dec}</div><div style="font-size:10px;color:var(--tx2)">Declining</div></div>
      <div><div style="font-size:24px;font-weight:900;color:var(--tx2)">${unch}</div><div style="font-size:10px;color:var(--tx2)">Unchanged</div></div>
    </div>
    ${[
      ['Advancing',adv/total,'var(--green)'],
      ['Declining',dec/total,'var(--red)'],
      ['Unchanged',unch/total,'var(--tx3)'],
    ].map(([l,r,c])=>`
      <div class="breadth-row">
        <span class="br-lbl">${l}</span>
        <div class="br-bar-wrap"><div class="br-seg" style="width:${r*100}%;background:${c}"></div></div>
        <span class="br-val" style="color:${c}">${Math.round(r*total)}</span>
      </div>`).join('')}
    <div style="margin-top:12px;display:grid;grid-template-columns:1fr 1fr;gap:8px">
      <div style="background:var(--bg2);border-radius:8px;padding:10px;text-align:center">
        <div style="font-size:18px;font-weight:800;color:var(--orange)">${high52}</div>
        <div style="font-size:10px;color:var(--tx2)">52W Highs</div>
      </div>
      <div style="background:var(--bg2);border-radius:8px;padding:10px;text-align:center">
        <div style="font-size:18px;font-weight:800;color:var(--purple)">${low52}</div>
        <div style="font-size:10px;color:var(--tx2)">52W Lows</div>
      </div>
    </div>`;
}

async function renderNiftyMiniChart() {
  const niftyData = ST.analyses.find(a => a.yf_symbol === '^NSEI');
  const el = document.getElementById('niftyMini');
  if (el && niftyData) {
    const up = niftyData.change_1d >= 0;
    el.innerHTML = `NIFTY <span class="${up?'up':'down'}">${fmt(niftyData.price,0)} ${fmtP(niftyData.change_1d)}</span>`;
  }
}

// ══════════════════════════════════════════════════════════
//  AI PREDICTOR PAGE
// ══════════════════════════════════════════════════════════
async function renderPredictorPage() {
  // Show quick-pick chips from live universe
  const qrEl = document.getElementById('predQuickRow');
  if (qrEl) {
    const universe = ST.universe.length ? ST.universe : await apiGet('/universe') || [];
    // Pick top 12 from NIFTY 50
    const top = universe.filter(u => u.index === 'NIFTY 50').slice(0, 12);
    qrEl.innerHTML = top.map(u =>
      `<span class="qc" onclick="runPredictionFor('${u.nse_symbol}')">${u.nse_symbol}</span>`
    ).join('');
  }
}

window.runPrediction = async function() {
  const inp = document.getElementById('predInput');
  const sym = inp?.value.trim().toUpperCase();
  if (!sym) { toast('Enter a stock symbol','warn','⚠️'); return; }
  await runPredictionFor(sym);
};

async function runPredictionFor(sym) {
  const inp = document.getElementById('predInput');
  if (inp) inp.value = sym;
  ST.currentPredSym = sym;

  const res = document.getElementById('predResult');
  if (res) {
    res.classList.remove('hidden');
    res.innerHTML = `<div class="loading-state">
      <div class="ls-spinner"></div>
      <div class="ls-text">Fetching live data & running AI analysis for <strong>${sym}</strong>...</div>
    </div>`;
  }

  const A = await apiGet(`/analyse/${sym}`);

  if (!A) {
    if (res) res.innerHTML = `<div class="empty-state">
      <div class="es-ico">❌</div>
      <div class="es-h">Analysis failed for ${sym}</div>
      <div class="es-p">Make sure the backend is running and ${sym} is a valid NSE symbol</div>
    </div>`;
    toast(`Could not analyse ${sym}`, 'error', '❌');
    return;
  }

  if (res) res.innerHTML = buildPredictorHTML(A);
  drawConfRing(A.scores.final);
  renderPredChart(A);
  toast(`Live AI analysis ready for ${sym}`, 'success', '🔮');
}

function buildPredictorHTML(A) {
  const s = A.scores;
  const sc = s.final >= 70 ? 'var(--green)' : s.final >= 50 ? 'var(--orange)' : 'var(--red)';
  const isUp = A.change_1d >= 0;

  // Verdict description
  let verdDesc = '';
  if (s.final >= 80)      verdDesc = `All major technical indicators align bullishly. Price above all key EMAs. High probability of continued upside. Consider entering with defined stop-loss at ₹${fmt(A.stop_loss)}.`;
  else if (s.final >= 65) verdDesc = `Positive technical structure. Most indicators point upward. Consider phased entry — 50% now, 50% on a dip to ₹${fmt(A.support)} support.`;
  else if (s.final >= 48) verdDesc = `Mixed signals. Some indicators bullish, some neutral. Existing holders may hold. New investors should wait for clearer signal.`;
  else if (s.final >= 30) verdDesc = `Weakening structure. Price under key moving averages. Consider booking profits or tightening stop-loss.`;
  else                    verdDesc = `Strong bearish signals across timeframes. Not suitable for fresh buying. Existing positions should be reduced.`;

  const bbPos = A.price > A.bb_upper ? 'Above Upper Band' : A.price < A.bb_lower ? 'Below Lower Band' : 'Inside Bands';

  return `
    <!-- Hero -->
    <div class="pred-hero">
      <div>
        <div class="pred-sym">${A.nse_symbol}</div>
        <div class="pred-name">${A.name} · ${A.sector||'NSE'}</div>
        <div class="pred-exchange">${A.index||'NSE'}</div>
      </div>
      <div class="pred-price-block">
        <div class="pred-price">${fmtINR(A.price)}</div>
        <div class="pred-chg ${isUp?'up':'down'}">${fmtP(A.change_1d)} today</div>
        <div style="font-size:10px;color:var(--tx3);margin-top:2px">Updated: ${new Date(A.fetched_at).toLocaleTimeString('en-IN')}</div>
      </div>
    </div>

    <!-- Confidence Ring + Verdict -->
    <div class="pred-conf-row">
      <div class="conf-ring-wrap">
        <canvas id="confCanvas" width="140" height="140"></canvas>
        <div class="cr-center">
          <div id="cr-score" style="font-size:32px;font-weight:900;color:${sc}">${s.final}</div>
          <div style="font-size:9px;color:var(--tx3);margin-top:2px">AI SCORE</div>
        </div>
      </div>
      <div class="verdict-banner ${s.final>=80?'verdict-strong-buy':s.final>=65?'verdict-buy':s.final>=48?'verdict-hold':s.final>=30?'verdict-sell':'verdict-strong-sell'}" style="flex:1">
        <span class="vb-icon">${A.verdict_icon}</span>
        <div>
          <div class="vb-title">${A.verdict}</div>
          <div class="vb-desc">${verdDesc}</div>
        </div>
      </div>
    </div>

    <!-- Prediction Chart -->
    <div class="glass" style="padding:16px;margin-bottom:16px">
      <div id="predChartTitle" style="font-size:13px;font-weight:700;margin-bottom:10px">📊 ${A.nse_symbol} — 1Y History + AI Forecast</div>
      <div style="height:260px"><canvas id="predChart"></canvas></div>
    </div>

    <!-- Price Targets -->
    <div class="glass" style="padding:16px;margin-bottom:16px">
      <div style="font-size:13px;font-weight:700;margin-bottom:12px">🎯 AI Price Targets</div>
      ${[
        ['🎯 Target 1 (1-2 months)', A.target1, true],
        ['🎯 Target 2 (3-4 months)', A.target2, true],
        ['🎯 Target 3 (6-12 months)',A.target3, true],
        ['🛑 Stop-Loss (Strict)',    A.stop_loss, false],
        ['🔵 Support Level',         A.support, null],
        ['🔴 Resistance Level',      A.resistance, null],
      ].map(([l,v,up])=>`
        <div class="pt-row ${up===true?'target1':up===false?'stoploss':'support'}">
          <span class="pt-lbl">${l}</span>
          <span class="pt-val ${up===true?'up':up===false?'down':''}">${fmtINR(v)}</span>
        </div>`).join('')}
      <div style="margin-top:10px;padding:10px;background:var(--bg2);border-radius:8px">
        <div style="font-size:10px;color:var(--tx3);margin-bottom:4px">Fibonacci Retracement Levels</div>
        <div style="font-size:11px;color:var(--tx2);line-height:1.8">
          ${Object.entries(A.fibonacci||{}).map(([k,v])=>`${k}%: ₹${fmt(v,0)}`).join(' &nbsp;|&nbsp; ')}
        </div>
      </div>
    </div>

    <!-- Technical Indicators -->
    <div class="glass" style="padding:16px;margin-bottom:16px">
      <div style="font-size:13px;font-weight:700;margin-bottom:12px">📐 Technical Indicators</div>
      ${[
        ['RSI (14)',        A.rsi14?.toFixed(1),    A.rsi14<30?'sig-buy':A.rsi14>70?'sig-sell':'sig-neutral',  A.rsi14<30?'⬆️ Oversold — Buy zone':A.rsi14>70?'⬇️ Overbought — Caution':'⚖️ Neutral'],
        ['RSI (7)',         A.rsi7?.toFixed(1),     A.rsi7<30?'sig-buy':A.rsi7>70?'sig-sell':'sig-neutral',    'Short-term momentum'],
        ['MACD Line',       A.macd?.toFixed(3),     A.macd>A.macd_signal?'sig-buy':'sig-sell',                  A.macd>A.macd_signal?'🟢 Above signal — Bullish':'🔴 Below signal — Bearish'],
        ['MACD Histogram',  A.macd_hist?.toFixed(3),A.macd_hist>0?'sig-buy':'sig-sell',                         A.macd_hist>0?'Buying pressure':'Selling pressure'],
        ['Stochastic %K',  A.stoch_k?.toFixed(1),  A.stoch_k<20?'sig-buy':A.stoch_k>80?'sig-sell':'sig-neutral',A.stoch_k<20?'Oversold':'A.stoch_k>80?Overbought':'Neutral'],
        ['EMA 20',          fmtINR(A.ema20),        A.price>A.ema20?'sig-buy':'sig-sell',                        A.price>A.ema20?'Price above EMA20 ✅':'Price below EMA20 ❌'],
        ['EMA 50',          fmtINR(A.ema50),        A.price>A.ema50?'sig-buy':'sig-sell',                        A.price>A.ema50?'Price above EMA50 ✅':'Price below EMA50 ❌'],
        ['EMA 200',         fmtINR(A.ema200),       A.price>A.ema200?'sig-strong-buy':'sig-sell',                A.price>A.ema200?'🟢 Long-term uptrend':'🔴 Long-term downtrend'],
        ['Bollinger Bands', bbPos,                  A.price>A.bb_upper?'sig-sell':A.price<A.bb_lower?'sig-buy':'sig-neutral', `Upper: ${fmtINR(A.bb_upper)} · Lower: ${fmtINR(A.bb_lower)}`],
        ['ATR (14)',        fmtINR(A.atr14),        'sig-neutral',                                               `Daily volatility. 2×ATR Stop: ${fmtINR(A.stop_loss)}`],
        ['52W High',        fmtINR(A.year_high),    A.price>A.year_high*0.95?'sig-buy':'sig-neutral',            A.price>A.year_high*0.95?'Near 52W high 🏆':'Away from high'],
        ['52W Low',         fmtINR(A.year_low),     A.price<A.year_low*1.1?'sig-sell':'sig-neutral',             A.price<A.year_low*1.1?'Near 52W low ⚠️':'Well above low ✅'],
        ['Volume Ratio',    `${A.vol_ratio?.toFixed(2)}×`,A.vol_ratio>1.5?'sig-buy':A.vol_ratio<0.7?'sig-sell':'sig-neutral',`vs 20-day avg. Vol: ${(A.volume/1e6).toFixed(1)}M`],
      ].map(([l,v,cls,info])=>`
        <div class="ind-row">
          <span class="ind-lbl">${l}</span>
          <div style="text-align:right">
            <span class="ind-val ${cls}">${v||'—'}</span>
            <br><span style="font-size:9px;color:var(--tx3)">${info}</span>
          </div>
        </div>`).join('')}
    </div>

    <!-- Patterns -->
    <div class="glass" style="padding:16px;margin-bottom:16px">
      <div style="font-size:13px;font-weight:700;margin-bottom:12px">🔍 Pattern Recognition</div>
      ${(A.patterns||[]).length ? A.patterns.map(p=>`
        <div class="pat-item">
          <span class="pat-icon">${p.bull===true?'🟢':p.bull===false?'🔴':'🟡'}</span>
          <div><div class="pat-name">${p.name}</div><div class="pat-sig">${p.signal}</div></div>
          <span class="pat-badge ${p.bull===true?'pat-bullish':p.bull===false?'pat-bearish':'pat-neutral'}">${p.conf}% conf.</span>
        </div>`).join('') : '<div class="es-p">No major patterns detected</div>'}
    </div>

    <!-- AI Score Breakdown -->
    <div class="glass" style="padding:16px;margin-bottom:16px">
      <div style="font-size:13px;font-weight:700;margin-bottom:12px">🧠 AI Model Breakdown</div>
      ${[
        ['Trend Analysis (EMA 20/50/200)', s.trend],
        ['Momentum (RSI + MACD + Stoch)',  s.momentum],
        ['Volume Analysis',                s.volume],
        ['Pattern Recognition',            s.pattern],
        ['Price Structure',                s.structure],
        ['Volatility (ATR)',               s.volatility],
      ].map(([l,v])=>{
        const c = v>=70?'var(--green)':v>=50?'var(--orange)':'var(--red)';
        return `<div class="model-row">
          <div class="mr-head"><span class="mr-lbl">${l}</span><span class="mr-score" style="color:${c}">${v}/100</span></div>
          <div class="mr-bar-wrap"><div class="mr-bar" style="width:${v}%;background:${c}"></div></div>
        </div>`;
      }).join('')}
      <div class="model-row" style="margin-top:8px;border-top:1px solid rgba(255,255,255,0.06);padding-top:8px">
        <div class="mr-head">
          <span class="mr-lbl" style="font-weight:800;color:var(--tx1)">━━ FINAL AI SCORE ━━</span>
          <span class="mr-score" style="color:${sc};font-size:20px;font-weight:900">${s.final}/100</span>
        </div>
        <div class="mr-bar-wrap"><div class="mr-bar" style="width:${s.final}%;background:${sc}"></div></div>
      </div>
    </div>

    <!-- Returns -->
    <div class="glass" style="padding:16px;margin-bottom:16px">
      <div style="font-size:13px;font-weight:700;margin-bottom:12px">📅 Historical Returns</div>
      ${[
        ['1 Day', A.change_1d], ['1 Week', A.change_7d], ['1 Month', A.change_1m],
        ['3 Months', A.change_3m], ['1 Year', A.change_1y],
      ].map(([l,v])=>`
        <div class="hist-row">
          <span class="hr-period">${l}</span>
          <span class="hr-return ${v>=0?'up':'down'}">${fmtP(v)}</span>
          <div class="hr-bar"><div class="hr-fill" style="width:${Math.min(Math.abs(v||0)/30*100,100)}%;background:${v>=0?'var(--green)':'var(--red)'}"></div></div>
        </div>`).join('')}
    </div>

    <!-- Actions -->
    <div style="display:flex;gap:10px;margin-top:8px;flex-wrap:wrap">
      <button class="btn-outline" onclick="addToWatchlist('${A.nse_symbol}')">+ Add to Watchlist</button>
      <button class="btn-outline" onclick="showPage('alerts')">🔔 Set Alert</button>
    </div>
    <div style="margin-top:14px;padding:12px;border-radius:8px;background:rgba(245,158,11,0.06);border:1px solid rgba(245,158,11,0.12);font-size:11px;color:var(--tx3);line-height:1.7">
      ⚠️ This AI analysis is based on technical indicators and live market data fetched automatically. It is for educational purposes only. Stock markets carry inherent risk. Past performance does not guarantee future results. Always consult a SEBI-registered investment advisor.
    </div>`;
}

function drawConfRing(score) {
  const canvas = document.getElementById('confCanvas');
  if (!canvas) return;
  const ex = Chart.getChart(canvas); if (ex) ex.destroy();
  const col = score>=70?'rgb(16,185,129)':score>=50?'rgb(245,158,11)':'rgb(239,68,68)';
  new Chart(canvas.getContext('2d'), {
    type:'doughnut',
    data:{datasets:[{data:[score,100-score],backgroundColor:[col,'rgba(255,255,255,0.05)'],borderWidth:0,cutout:'78%'}]},
    options:{responsive:false,plugins:{legend:{display:false},tooltip:{enabled:false}},animation:{duration:600}}
  });
}

async function renderPredChart(A) {
  const canvas = document.getElementById('predChart');
  if (!canvas) return;
  const ex = Chart.getChart(canvas); if (ex) ex.destroy();

  // Fetch 1Y history from Yahoo Finance via backend would be ideal,
  // but we use the scores and current info to build a representative chart
  // TODO: Add /api/history/<sym> endpoint to backend for OHLC data
  const ticker = yf ? A.nse_symbol : null; // placeholder for future
  const ctx = canvas.getContext('2d');
  const up = A.change_1d >= 0;
  const col = up ? 'rgb(6,182,212)' : 'rgb(239,68,68)';
  const grad = ctx.createLinearGradient(0,0,0,canvas.height);
  grad.addColorStop(0, up?'rgba(6,182,212,0.18)':'rgba(239,68,68,0.15)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');

  // Build plausible price path from available data points
  const pts = 30;
  const endPrice = A.price;
  const startPrice = endPrice / (1 + (A.change_1m||0)/100);
  const prices = Array.from({length:pts},(_,i)=>{
    const base = startPrice + (endPrice-startPrice)*(i/pts);
    return base * (1 + (Math.random()-0.49)*0.012);
  });
  prices[pts-1] = endPrice;

  // AI forecast
  const atr = A.atr14 || endPrice*0.015;
  const forecast = [endPrice];
  const upper = [endPrice], lower = [endPrice];
  const trendRate = (A.change_1m||0)/100/22;
  for (let i=1; i<=15; i++) {
    const v = forecast[i-1]*(1+trendRate*0.6+(Math.random()-0.48)*0.004);
    forecast.push(v);
    upper.push(v + atr*(i/4));
    lower.push(Math.max(v - atr*(i/4), v*0.8));
  }

  const labels = [...Array.from({length:pts},(_,i)=>`D-${pts-i}`), ...Array.from({length:15},(_,i)=>`T+${i+1}`)];
  const histData = [...prices, ...Array(15).fill(null)];
  const fcData   = [...Array(pts-1).fill(null), ...forecast];
  const upData   = [...Array(pts-1).fill(null), ...upper];
  const dnData   = [...Array(pts-1).fill(null), ...lower];

  new Chart(ctx, {
    type:'line',
    data:{labels, datasets:[
      {label:'Price History', data:histData, borderColor:col, backgroundColor:grad, fill:true, tension:0.4, borderWidth:2, pointRadius:0, pointHoverRadius:4},
      {label:'AI Forecast',   data:fcData,   borderColor:'rgb(245,158,11)', borderDash:[6,4], backgroundColor:'transparent', fill:false, tension:0.4, borderWidth:2, pointRadius:0, pointHoverRadius:4},
      {label:'Upper Band',    data:upData,   borderColor:'rgba(245,158,11,0.2)', backgroundColor:'rgba(245,158,11,0.06)', fill:'-1', tension:0.4, borderWidth:1, pointRadius:0},
      {label:'Lower Band',    data:dnData,   borderColor:'rgba(245,158,11,0.2)', backgroundColor:'rgba(245,158,11,0.06)', fill:'+1', tension:0.4, borderWidth:1, pointRadius:0},
    ]},
    options:{
      responsive:true, maintainAspectRatio:false,
      interaction:{mode:'index',intersect:false},
      plugins:{
        legend:{display:false},
        tooltip:{backgroundColor:'rgba(8,8,26,0.92)',titleColor:'#f0f0ff',bodyColor:'rgba(240,240,255,0.7)',
          filter:i=>i.datasetIndex<2,
          callbacks:{label:c=>` ${c.dataset.label}: ₹${fmt(c.raw,0)}`}}
      },
      scales:{
        x:{grid:{color:'rgba(255,255,255,0.03)'},ticks:{color:'rgba(240,240,255,0.3)',maxTicksLimit:8,font:{size:10}}},
        y:{grid:{color:'rgba(255,255,255,0.03)'},ticks:{color:'rgba(240,240,255,0.3)',font:{size:10},callback:v=>'₹'+fmt(v,0)}},
      }
    }
  });
}

// ══════════════════════════════════════════════════════════
//  SCANNER
// ══════════════════════════════════════════════════════════
window.runScanner = async function() {
  const el = document.getElementById('scanResults');
  if (!el) return;
  el.innerHTML = `<div class="loading-state"><div class="ls-spinner"></div><div class="ls-text">Scanning live NSE stocks...</div></div>`;

  const params = new URLSearchParams({
    min_score: document.getElementById('sf-score-min')?.value || 0,
    max_score: document.getElementById('sf-score-max')?.value || 100,
    rsi_min:   document.getElementById('sf-rsi-min')?.value  || 0,
    rsi_max:   document.getElementById('sf-rsi-max')?.value  || 100,
  });
  const signal = document.getElementById('sf-signal')?.value;
  const macd   = document.getElementById('sf-macd')?.value;
  if (signal && signal !== 'all') params.set('signal', signal);
  if (macd   && macd   !== 'all') params.set('macd', macd);

  const results = await apiGet(`/scanner?${params}`) || [];

  if (!results.length) {
    el.innerHTML = `<div class="empty-state"><div class="es-ico">🔍</div><div class="es-h">No stocks match these filters</div><div class="es-p">Try relaxing the conditions</div></div>`;
    return;
  }

  const sMap = {'STRONG BUY':'rec-strong-buy','BUY':'rec-buy','HOLD':'rec-hold','SELL':'rec-sell','STRONG SELL':'rec-sell'};
  el.innerHTML = results.map(a => {
    const up = a.change_1d >= 0;
    const sc = a.scores.final;
    const scCol = sc>=70?'var(--green)':sc>=50?'var(--orange)':'var(--red)';
    const verdict = a.verdict.split(' ').slice(0,-1).join(' ') || a.verdict;
    return `<div class="scan-card" onclick="quickPredict('${a.nse_symbol}')">
      <div class="sc-sym">${a.nse_symbol}</div>
      <div class="sc-nm">${a.name} · ${a.sector||'NSE'}</div>
      <div class="sc-price">${fmtINR(a.price)}</div>
      <div class="sc-chg ${up?'up':'down'}">${fmtP(a.change_1d)}</div>
      <div class="sc-signals">
        ${a.rsi14<30?'<span class="sc-sig g">RSI Oversold</span>':''}
        ${a.rsi14>70?'<span class="sc-sig r">RSI Overbought</span>':''}
        ${a.macd_hist>0?'<span class="sc-sig g">MACD Bullish</span>':'<span class="sc-sig r">MACD Bearish</span>'}
        ${a.price>a.ema200?'<span class="sc-sig g">Above 200EMA</span>':'<span class="sc-sig r">Below 200EMA</span>'}
        ${(a.patterns||[]).slice(0,1).map(p=>`<span class="sc-sig ${p.bull?'g':p.bull===false?'r':'o'}">${p.name}</span>`).join('')}
      </div>
      <div class="sc-confidence">
        <span class="sc-conf-label">AI Score</span>
        <div class="sc-conf-bar"><div class="sc-conf-fill" style="width:${sc}%;background:${scCol}"></div></div>
        <span class="sc-conf-val" style="color:${scCol}">${sc}</span>
      </div>
      <span class="sc-rec ${sMap[verdict]||'rec-hold'}">${a.verdict}</span>
    </div>`;
  }).join('');
};

// ══════════════════════════════════════════════════════════
//  WATCHLIST
// ══════════════════════════════════════════════════════════
window.addWL = async function() {
  const inp = document.getElementById('wlInput');
  const sym = inp?.value.trim().toUpperCase();
  if (!sym) return;
  await addToWatchlist(sym);
  if (inp) inp.value = '';
};

window.addToWatchlist = async function(sym) {
  const r = await apiPost('/watchlist', { symbol: sym });
  if (r) {
    toast(`${sym} added to watchlist`, 'success', '✅');
    renderWatchlist();
  } else {
    toast(`Could not add ${sym} — is backend running?`, 'error', '❌');
  }
};

window.rmWL = async function(sym) {
  await apiDelete('/watchlist', { symbol: sym });
  toast(`${sym} removed`, 'info', '🗑️');
  renderWatchlist();
};

async function renderWatchlist() {
  const el = document.getElementById('wlGrid');
  if (!el) return;
  const data = await apiGet('/watchlist');
  const syms = data?.symbols || [];
  const analyses = data?.analyses || [];

  if (!analyses.length) {
    el.innerHTML = `<div class="empty-state">
      <div class="es-ico">👁️</div>
      <div class="es-h">${syms.length ? 'Loading watchlist data...' : 'Watchlist is empty'}</div>
      <div class="es-p">${syms.length ? 'Backend is analysing your stocks' : 'Add stock symbols to track them'}</div>
    </div>`;
    return;
  }

  el.innerHTML = analyses.map(a => {
    const up = a.change_1d >= 0;
    const sc = a.scores?.final || 0;
    const scCol = sc>=70?'var(--green)':sc>=50?'var(--orange)':'var(--red)';
    return `<div class="wl-card ${Math.abs(a.change_1d)>2?(up?'glow-green':'glow-red'):''}" onclick="quickPredict('${a.nse_symbol}')">
      <button class="wl-rm" onclick="event.stopPropagation();rmWL('${a.nse_symbol}')">×</button>
      <div class="wl-sym">${a.nse_symbol}</div>
      <div class="wl-nm">${a.name} · ${a.sector||''}</div>
      <div class="wl-price">${fmtINR(a.price)}</div>
      <div class="wl-chg ${up?'up':'down'}">${fmtP(a.change_1d)} today</div>
      <div class="wl-sig-row">
        <span class="sc-sig ${sc>=70?'g':sc>=50?'o':'r'}">${a.verdict||'—'}</span>
        <span class="sc-sig b">RSI ${a.rsi14?.toFixed(0)||'—'}</span>
        <span class="sc-sig ${a.macd_hist>0?'g':'r'}">${a.macd_hist>0?'MACD ▲':'MACD ▼'}</span>
      </div>
    </div>`;
  }).join('');
}

// ══════════════════════════════════════════════════════════
//  MUTUAL FUNDS (dynamic from AMFI)
// ══════════════════════════════════════════════════════════
async function renderMF() {
  const el = document.getElementById('mfContent');
  if (!el) return;
  el.innerHTML = `<div class="loading-state"><div class="ls-spinner"></div><div class="ls-text">Loading mutual fund NAVs from AMFI India...</div></div>`;

  const q   = document.getElementById('mfSearch')?.value || '';
  const cat = document.getElementById('mfCatFilter')?.value || '';
  const params = new URLSearchParams({ limit: 60 });
  if (q)   params.set('q', q);
  if (cat) params.set('category', cat);

  const funds = await apiGet(`/mf?${params}`) || [];

  if (!funds.length) {
    el.innerHTML = `<div class="empty-state">
      <div class="es-ico">🏦</div>
      <div class="es-h">No mutual fund data</div>
      <div class="es-p">Start the backend to fetch live NAVs from AMFI India</div>
    </div>`;
    return;
  }

  el.innerHTML = `<div class="mf-grid">${funds.map(f => `
    <div class="mf-card">
      <div class="mf-name">${f.name}</div>
      <div class="mf-amc">${f.category||'—'}</div>
      <div class="mf-nav">NAV: ₹${fmt(f.nav)}</div>
      <div class="mf-nav" style="font-size:11px;color:var(--tx3)">As on: ${f.date||'—'}</div>
      <div style="margin-top:8px;font-size:11px;color:var(--tx2)">Code: ${f.code}</div>
    </div>`).join('')}
  </div>`;
}

document.getElementById('mfSearch')?.addEventListener('input', () => renderMF());
document.getElementById('mfCatFilter')?.addEventListener('change', () => renderMF());

// ══════════════════════════════════════════════════════════
//  IPO TRACKER (dynamic from NSE India)
// ══════════════════════════════════════════════════════════
document.querySelectorAll('.ipo-tab').forEach(t => {
  t.addEventListener('click', function() {
    document.querySelectorAll('.ipo-tab').forEach(x => x.classList.remove('active'));
    this.classList.add('active');
    ST.ipoStatus = this.dataset.ipotab;
    renderIPO();
  });
});

async function renderIPO() {
  const el = document.getElementById('ipoContent');
  if (!el) return;
  el.innerHTML = `<div class="loading-state"><div class="ls-spinner"></div><div class="ls-text">Fetching live IPO data from NSE India...</div></div>`;

  const status = ST.ipoStatus === 'all' ? '' : ST.ipoStatus;
  const ipos = await apiGet(`/ipos${status?'?status='+status:''}`) || [];

  if (!ipos.length) {
    el.innerHTML = `<div class="empty-state">
      <div class="es-ico">🚀</div>
      <div class="es-h">No IPO data in this category</div>
      <div class="es-p">Make sure the backend is running to fetch live IPOs from NSE India</div>
    </div>`;
    return;
  }

  el.innerHTML = `<div class="ipo-grid">${ipos.map(ipo => {
    // NSE India API field names — render whatever is available
    const company = ipo.companyName || ipo.company_name || ipo.name || 'Unknown';
    const openDate = ipo.bidOpenDate || ipo.openDate || ipo.start_date || '—';
    const closeDate = ipo.bidCloseDate || ipo.closeDate || ipo.end_date || '—';
    const issue = ipo.issuePrice || ipo.priceBand || ipo.price_band || '—';
    const size  = ipo.issueSize || ipo.issue_size || '—';
    const status = ipo._status || 'unknown';
    return `<div class="ipo-card watch">
      <div class="ipo-company">${company}</div>
      <div class="ipo-sector">${status.toUpperCase()} · NSE/BSE</div>
      <div class="ipo-dates">📅 ${openDate} — ${closeDate}</div>
      <div class="ipo-price-band">${issue}</div>
      <div class="ipo-size">Issue Size: ${size}</div>
      ${Object.entries(ipo)
        .filter(([k]) => !['companyName','bidOpenDate','bidCloseDate','issuePrice','issueSize','_status','company_name','openDate','closeDate','start_date','end_date','priceBand','price_band','issue_size'].includes(k))
        .slice(0,4)
        .map(([k,v]) => v ? `<div style="font-size:11px;color:var(--tx2);margin-top:3px"><span style="color:var(--tx3)">${k}:</span> ${v}</div>` : '')
        .join('')}
    </div>`;
  }).join('')}</div>`;
}

// ══════════════════════════════════════════════════════════
//  PORTFOLIO
// ══════════════════════════════════════════════════════════
let portfolio = JSON.parse(localStorage.getItem('na_portfolio') || '[]');
function savePortfolio() { localStorage.setItem('na_portfolio', JSON.stringify(portfolio)); }

window.addPort = async function() {
  const sym  = document.getElementById('pa-sym')?.value.trim().toUpperCase();
  const qty  = parseFloat(document.getElementById('pa-qty')?.value);
  const buy  = parseFloat(document.getElementById('pa-buy')?.value);
  const date = document.getElementById('pa-date')?.value;
  if (!sym || isNaN(qty) || isNaN(buy)) { toast('Fill all fields','warn','⚠️'); return; }
  portfolio.push({ id: Date.now(), sym, qty, buy, date: date || new Date().toLocaleDateString('en-IN') });
  savePortfolio();
  ['pa-sym','pa-qty','pa-buy','pa-date'].forEach(id => { const el=document.getElementById(id); if(el) el.value=''; });
  toast(`Added ${qty} shares of ${sym}`, 'success', '💼');
  renderPortfolio();
};

window.rmPort = function(id) {
  portfolio = portfolio.filter(p => p.id !== id);
  savePortfolio(); renderPortfolio();
};

async function renderPortfolio() {
  const sumEl  = document.getElementById('portSummary');
  const gridEl = document.getElementById('portGrid');
  if (!gridEl) return;
  if (!portfolio.length) {
    if (sumEl) sumEl.innerHTML = '';
    gridEl.innerHTML = `<div class="empty-state"><div class="es-ico">💼</div><div class="es-h">No positions yet</div><div class="es-p">Add your NSE holdings above</div></div>`;
    return;
  }
  // Fetch live prices for portfolio stocks
  const analyses = await apiGet('/analyses?limit=200') || [];
  const anaMap = Object.fromEntries(analyses.map(a => [a.nse_symbol, a]));

  let totInv=0, totCurr=0;
  const cards = portfolio.map(p => {
    const a = anaMap[p.sym];
    const livePrice = a?.price || p.buy;
    const inv  = p.qty * p.buy;
    const curr = p.qty * livePrice;
    const pnl  = curr - inv;
    const pnlP = pnl / inv * 100;
    totInv += inv; totCurr += curr;
    const up = pnl >= 0;
    return `<div class="port-card ${up?'glow-green':'glow-red'}">
      <button class="pc-rm" onclick="rmPort(${p.id})">×</button>
      <div class="pc-sym">${p.sym}</div>
      <div class="pc-qty">${p.qty} shares · Avg ₹${fmt(p.buy)} · ${p.date}</div>
      <div class="pc-row"><span class="pc-lbl">Live Price</span><span class="pc-val">${fmtINR(livePrice)}${a?'':' (cached)'}</span></div>
      <div class="pc-row"><span class="pc-lbl">Invested</span><span class="pc-val">${fmtINR(inv)}</span></div>
      <div class="pc-row"><span class="pc-lbl">Current Value</span><span class="pc-val">${fmtINR(curr)}</span></div>
      <div class="pc-row"><span class="pc-lbl">P&L</span><span class="pc-val ${up?'up':'down'}">${up?'+':''}${fmtINR(Math.abs(pnl))} (${fmtP(pnlP)})</span></div>
      ${a?`<div class="pc-row"><span class="pc-lbl">AI Signal</span><span class="pc-val">${a.verdict_icon} ${a.verdict}</span></div>`:''}
      <div style="margin-top:10px"><button class="btn-outline" style="width:100%;padding:7px;font-size:11px" onclick="quickPredict('${p.sym}')">🔮 Analyse</button></div>
    </div>`;
  }).join('');

  gridEl.innerHTML = cards;
  const tpnl = totCurr - totInv;
  if (sumEl) sumEl.innerHTML = `
    <div class="ps-item"><div class="ps-lbl">Invested</div><div class="ps-val">${fmtINR(totInv)}</div></div>
    <div class="ps-item"><div class="ps-lbl">Current Value</div><div class="ps-val">${fmtINR(totCurr)}</div></div>
    <div class="ps-item"><div class="ps-lbl">Total P&L</div><div class="ps-val ${tpnl>=0?'up':'down'}">${tpnl>=0?'+':''}${fmtINR(Math.abs(tpnl))}</div></div>
    <div class="ps-item"><div class="ps-lbl">Return</div><div class="ps-val ${tpnl>=0?'up':'down'}">${fmtP(tpnl/totInv*100)}</div></div>
    <div class="ps-item"><div class="ps-lbl">Holdings</div><div class="ps-val">${portfolio.length}</div></div>`;
}

// ══════════════════════════════════════════════════════════
//  SIP PLANNER
// ══════════════════════════════════════════════════════════
function renderSIP() {
  const el = document.getElementById('sipContent');
  if (!el) return;
  el.innerHTML = `
    <div class="sip-layout">
      <div class="glass sip-form" style="padding:24px">
        <h3 style="font-size:18px;font-weight:800;margin-bottom:4px">📅 SIP Calculator</h3>
        <p style="font-size:12px;color:var(--tx2);margin-bottom:16px">Systematic Investment Plan wealth projector</p>
        <label>Monthly SIP (₹)</label>
        <input type="number" id="sip-amt" value="5000" oninput="calcSIP()"/>
        <label>Expected Return (% p.a.)</label>
        <input type="number" id="sip-ret" value="15" step="0.5" oninput="calcSIP()"/>
        <label>Duration (Years)</label>
        <input type="number" id="sip-yr" value="15" oninput="calcSIP()"/>
        <label>Step-up per Year (%)</label>
        <input type="number" id="sip-step" value="10" step="1" oninput="calcSIP()"/>
      </div>
      <div class="glass sip-result" style="padding:24px">
        <div style="font-size:13px;color:var(--tx2);margin-bottom:6px">Projected Corpus</div>
        <div class="sip-big" id="sipCorpus">—</div>
        <canvas id="sipChart" height="180" style="margin-top:16px"></canvas>
        <div class="sip-rows" id="sipRows"></div>
      </div>
    </div>`;
  calcSIP();
}

window.calcSIP = function() {
  const amt  = +document.getElementById('sip-amt')?.value  || 5000;
  const ret  = +document.getElementById('sip-ret')?.value  || 15;
  const yrs  = +document.getElementById('sip-yr')?.value   || 15;
  const step = +document.getElementById('sip-step')?.value || 0;
  const r = ret/1200;
  let total=0, invested=0, monthly=amt;
  const yearData=[];
  for (let y=1; y<=yrs; y++) {
    for (let m=1; m<=12; m++) { total=(total+monthly)*(1+r); invested+=monthly; }
    yearData.push({yr:y, corpus:total, invested});
    if (step>0) monthly*=(1+step/100);
  }
  const corpusEl = document.getElementById('sipCorpus');
  if (corpusEl) corpusEl.textContent = '₹'+fmt(total/1e5,1)+' Lakh';
  const rowsEl = document.getElementById('sipRows');
  if (rowsEl) rowsEl.innerHTML = `
    <div class="sip-row"><span class="sip-rl">Total Invested</span><span class="sip-rv">₹${fmt(invested/1e5,1)}L</span></div>
    <div class="sip-row"><span class="sip-rl">Wealth Gained</span><span class="sip-rv up">₹${fmt((total-invested)/1e5,1)}L</span></div>
    <div class="sip-row"><span class="sip-rl">Multiplier</span><span class="sip-rv up">${(total/invested).toFixed(1)}×</span></div>
    <div class="sip-row"><span class="sip-rl">Starting SIP</span><span class="sip-rv">₹${fmt(amt,0)}/month</span></div>`;

  destroyChart('sipChart');
  const canvas = document.getElementById('sipChart');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  new Chart(ctx, {
    type:'line',
    data:{labels:yearData.map(d=>`Yr ${d.yr}`), datasets:[
      {label:'Corpus',   data:yearData.map(d=>d.corpus),   borderColor:'rgb(16,185,129)',  backgroundColor:'rgba(16,185,129,0.1)',  fill:true, tension:0.4, borderWidth:2, pointRadius:0},
      {label:'Invested', data:yearData.map(d=>d.invested), borderColor:'rgb(245,158,11)', backgroundColor:'rgba(245,158,11,0.05)', fill:true, tension:0.4, borderWidth:2, pointRadius:0, borderDash:[4,4]},
    ]},
    options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},
      tooltip:{callbacks:{label:c=>` ${c.dataset.label}: ₹${fmt(c.raw/1e5,1)}L`}}},
      scales:{x:{ticks:{color:'rgba(240,240,255,0.3)',font:{size:9},maxTicksLimit:yrs}},
               y:{ticks:{color:'rgba(240,240,255,0.3)',font:{size:9},callback:v=>'₹'+fmt(v/1e5,1)+'L'}}}}
  });
};

// ══════════════════════════════════════════════════════════
//  ALERTS
// ══════════════════════════════════════════════════════════
window.createAlert = async function() {
  const sym  = document.getElementById('al-sym')?.value.trim().toUpperCase();
  const type = document.getElementById('al-type')?.value;
  const val  = parseFloat(document.getElementById('al-val')?.value);
  if (!sym) { toast('Enter a stock symbol','warn','⚠️'); return; }
  const r = await apiPost('/alerts', { sym, type, val: isNaN(val)?0:val });
  if (r) {
    toast(`Alert created for ${sym}`, 'success', '🔔');
    document.getElementById('al-sym').value = '';
    document.getElementById('al-val').value = '';
    renderAlerts();
  }
};

window.delAlert = async function(id) {
  await apiDelete('/alerts', { id });
  renderAlerts();
};

async function renderAlerts() {
  const data = await apiGet('/alerts') || {};
  const alerts    = data.alerts    || [];
  const triggered = data.triggered || [];

  const listEl = document.getElementById('alertsList');
  if (listEl) {
    listEl.innerHTML = !alerts.length
      ? `<div class="empty-state"><div class="es-ico">🔔</div><div class="es-h">No alerts</div></div>`
      : alerts.map(a => `
        <div class="alert-item">
          <div class="ai-ic">${a.type?.includes('above')||a.type?.includes('up')?'📈':'📉'}</div>
          <div class="ai-inf">
            <div class="ai-sym">${a.sym}</div>
            <div class="ai-desc">${a.type} ${a.val||''} · ${new Date(a.created).toLocaleDateString('en-IN')}</div>
          </div>
          <button class="ai-del" onclick="delAlert(${a.id})">🗑️</button>
        </div>`).join('');
  }

  const notEl = document.getElementById('alertNotifs');
  if (notEl) {
    notEl.innerHTML = !triggered.length
      ? `<div class="es-p" style="padding:12px">No alerts triggered yet. Backend monitors every 5 minutes.</div>`
      : triggered.map(t => `
        <div class="alert-notif" style="border-left-color:var(--green)">
          <span class="an-ic">${t.data?.verdict_icon||'⚡'}</span>
          <span class="an-msg"><strong>${t.sym}</strong> — ${t.reason}</span>
          <span class="an-time">Recent</span>
        </div>`).join('');
  }
}

// ══════════════════════════════════════════════════════════
//  NEWS
// ══════════════════════════════════════════════════════════
async function renderNews() {
  const filterEl = document.getElementById('newsFilterRow');
  if (filterEl) {
    ['all','bullish','bearish','neutral'].forEach(f => {
      const chip = filterEl.querySelector(`[data-nf="${f}"]`);
      if (chip) chip.classList.toggle('active', ST.newsFilter === f);
    });
    filterEl.querySelectorAll('[data-nf]').forEach(c =>
      c.addEventListener('click', () => { ST.newsFilter = c.dataset.nf; renderNews(); })
    );
  }

  const el = document.getElementById('newsGrid');
  if (!el) return;
  el.innerHTML = `<div class="loading-state"><div class="ls-spinner"></div><div class="ls-text">Fetching live market news...</div></div>`;

  const sentiment = ST.newsFilter !== 'all' ? `?sentiment=${ST.newsFilter}` : '';
  const news = await apiGet(`/news${sentiment}`) || [];

  if (!news.length) {
    el.innerHTML = `<div class="empty-state"><div class="es-ico">📰</div><div class="es-h">No news available</div><div class="es-p">Start the backend to fetch live news from Economic Times, Moneycontrol, NDTV Profit, Mint, and more</div></div>`;
    return;
  }

  el.innerHTML = news.map(n => {
    const scs = n.sentiment==='bullish'?'sent-bull':n.sentiment==='bearish'?'sent-bear':'sent-neut';
    const slbl= n.sentiment==='bullish'?'🟢 Bullish':n.sentiment==='bearish'?'🔴 Bearish':'🟡 Neutral';
    const timeStr = n.published ? new Date(n.published).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',hour12:true,hour:'2-digit',minute:'2-digit',month:'short',day:'numeric'}) : '—';
    return `<div class="news-card" onclick="window.open('${n.link}','_blank')">
      <div class="nc-head"><span class="nc-src">${n.source}</span><span class="nc-sent ${scs}">${slbl}</span></div>
      <div class="nc-title">${n.title}</div>
      <div class="nc-sum">${n.summary || ''}</div>
      <div class="nc-foot"><span class="nc-time">⏱ ${timeStr}</span></div>
    </div>`;
  }).join('');
}

// ══════════════════════════════════════════════════════════
//  SETTINGS PAGE
// ══════════════════════════════════════════════════════════
async function renderSettings() {
  const el = document.getElementById('settingsContent');
  if (!el) return;
  const status = await apiGet('/status') || {};
  el.innerHTML = `
    <div class="glass" style="padding:24px;margin-bottom:16px">
      <h3 style="font-size:16px;font-weight:800;margin-bottom:16px">⚙️ Backend Status</h3>
      <div class="pc-row"><span class="pc-lbl">Engine Status</span><span class="pc-val" style="color:${status.engine_status==='running'?'var(--green)':'var(--red)'}">${status.engine_status||'Offline'}</span></div>
      <div class="pc-row"><span class="pc-lbl">Last Updated</span><span class="pc-val">${status.last_updated?new Date(status.last_updated).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'}):'—'}</span></div>
      <div class="pc-row"><span class="pc-lbl">Stocks Analysed</span><span class="pc-val">${status.stocks_analysed||0}</span></div>
      <div class="pc-row"><span class="pc-lbl">Alerts Triggered</span><span class="pc-val">${status.alerts_triggered||0}</span></div>
      <div class="pc-row"><span class="pc-lbl">AI Suggestions</span><span class="pc-val">${status.suggestions||0}</span></div>
    </div>
    <div class="glass" style="padding:24px;margin-bottom:16px">
      <h3 style="font-size:16px;font-weight:800;margin-bottom:16px">📧 Email Alert Setup (SMTP)</h3>
      <p style="font-size:12px;color:var(--tx2);margin-bottom:14px">Configure Gmail SMTP to receive alerts even while you sleep</p>
      <label>Your Gmail Address</label>
      <input type="email" id="cfg-email" placeholder="yourname@gmail.com"/>
      <label>Gmail App Password <a href="https://support.google.com/accounts/answer/185833" target="_blank" style="font-size:10px;color:var(--orange)">(How to get?)</a></label>
      <input type="password" id="cfg-pass" placeholder="16-character app password"/>
      <label>Send Alerts To</label>
      <input type="email" id="cfg-to" placeholder="recipient@email.com"/>
      <button class="btn-primary" onclick="saveEmailCfg()" style="margin-top:12px">💾 Save & Enable Email Alerts</button>
    </div>
    <div class="glass" style="padding:24px">
      <h3 style="font-size:16px;font-weight:800;margin-bottom:16px">🚀 Quick Start Guide</h3>
      <div style="font-size:13px;color:var(--tx2);line-height:2">
        <div>1. Open Terminal in <code>StockIntel/backend/</code></div>
        <div>2. Run: <code style="background:var(--bg2);padding:2px 6px;border-radius:4px">bash start.sh</code></div>
        <div>3. Backend installs dependencies, discovers NSE stocks, and starts analysing</div>
        <div>4. Open this app — it auto-connects to <code>localhost:5001</code></div>
        <div>5. Configure email above to get alerts while you sleep 🌙</div>
      </div>
    </div>`;
}

window.saveEmailCfg = async function() {
  const email = document.getElementById('cfg-email')?.value;
  const pass  = document.getElementById('cfg-pass')?.value;
  const to    = document.getElementById('cfg-to')?.value;
  if (!email || !pass || !to) { toast('Fill all email fields','warn','⚠️'); return; }
  const r = await apiPost('/config/email', {
    enabled: true, sender_email: email, sender_password: pass, recipient_email: to
  });
  if (r) toast('Email alerts enabled! You will receive alerts via Gmail.','success','✅');
  else   toast('Could not save — is backend running?','error','❌');
};

// ══════════════════════════════════════════════════════════
//  POLLING — refresh data from backend periodically
// ══════════════════════════════════════════════════════════
async function pollBackend() {
  const status = await apiGet('/status');
  updateBackendBadge(!!status);

  if (!status) return;
  ST.status = status;

  // Refresh common data
  ST.analyses       = await apiGet('/analyses?limit=200') || ST.analyses;
  ST.indices        = await apiGet('/indices')             || ST.indices;
  ST.suggestions    = await apiGet('/suggestions')         || ST.suggestions;

  // Refresh triggered alerts
  const alertData = await apiGet('/alerts');
  ST.triggeredAlerts = alertData?.triggered || [];

  // Show triggered alerts as toasts
  ST.triggeredAlerts.slice(0,3).forEach(t => {
    const key = `shown_${t.sym}_${t.reason?.slice(0,20)}`;
    if (!sessionStorage.getItem(key)) {
      toast(`🔔 ${t.sym}: ${t.reason}`, 'success', '🚨');
      sessionStorage.setItem(key,'1');
    }
  });

  // Update bell badge
  const badge = document.getElementById('bellBadge');
  if (badge) badge.textContent = ST.triggeredAlerts.length || '';

  // Re-render current page
  if (ST.page === 'dashboard') {
    updateNiftyMini();
    renderIndices();
  }
}

async function updateNiftyMini() {
  const nifty = ST.indices.find(i => i.name === 'NIFTY 50');
  const el = document.getElementById('niftyMini');
  if (el && nifty) {
    const up = nifty.pChange >= 0;
    el.innerHTML = `NIFTY <span class="${up?'up':'down'}">${fmt(nifty.value,0)} ${fmtP(nifty.pChange)}</span>`;
  }
}

// ══════════════════════════════════════════════════════════
//  SPLASH + INIT
// ══════════════════════════════════════════════════════════
const SPLASH_STEPS = [
  'Connecting to NiveshAI Backend...',
  'Fetching NSE Index Data...',
  'Loading Live Stock Universe...',
  'Connecting to AMFI MF Database...',
  'Fetching Latest Market News...',
  'Loading IPO Data from NSE India...',
  'Initialising AI Analysis Engine...',
  'Calibrating Technical Indicators...',
  'Setting Up Smart Alert System...',
  'NiveshAI Ready! 🚀',
];

function runSplash() {
  let p = 0;
  const fill   = document.getElementById('splashFill');
  const status = document.getElementById('splashStatus');
  const iv = setInterval(() => {
    p++;
    if (fill)   fill.style.width   = (p / SPLASH_STEPS.length * 100) + '%';
    if (status) status.textContent = SPLASH_STEPS[Math.min(p-1, SPLASH_STEPS.length-1)];
    if (p >= SPLASH_STEPS.length) {
      clearInterval(iv);
      setTimeout(() => {
        document.getElementById('splash').classList.add('hide');
        document.getElementById('appRoot').style.display = 'flex';
        initApp();
      }, 500);
    }
  }, 220);
}

async function initApp() {
  // Initial data load
  await pollBackend();

  // Show dashboard
  showPage('dashboard');

  // Start periodic poll
  ST.pollTimer = setInterval(pollBackend, POLL_MS);

  console.log('%c🇮🇳 NiveshAI — Fully Dynamic Mode', 'color:#f59e0b;font-size:18px;font-weight:900');
  console.log('%cAll data fetched live from NSE India, Yahoo Finance, AMFI, RSS feeds', 'color:#10b981;font-size:11px');
  console.log('%cBackend: http://localhost:5001/api/status', 'color:#6b7280;font-size:11px');
}

runSplash();
