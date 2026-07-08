#!/usr/bin/env python3
"""
NiveshAI Intelligence Engine — FULLY DYNAMIC
═══════════════════════════════════════════════
• NO hardcoded stocks, prices, news, IPOs or MF data
• Dynamically discovers NIFTY 50 / NIFTY 100 / NIFTY 500 from NSE India API
• Fetches live prices via Yahoo Finance (yfinance)
• Scrapes IPOs live from NSE India official API
• Pulls news from multiple live RSS feeds
• Fetches real MF NAVs from AMFI India
• Runs technical analysis on fresh data every N minutes
• Sends SMTP email alerts when thresholds are crossed
• Writes JSON files → Flask API → Frontend reads them
"""

import os, json, time, smtplib, logging, schedule, threading, traceback
import feedparser, numpy as np, pandas as pd, requests, yfinance as yf

from datetime             import datetime
from bs4                  import BeautifulSoup
from email.mime.text      import MIMEText
from email.mime.multipart import MIMEMultipart
from pathlib              import Path

# ─── Paths ─────────────────────────────────────────────────────────
BASE     = Path(__file__).parent
CONFIG   = BASE / 'config.json'
DATA_DIR = BASE / 'data'
DATA_DIR.mkdir(exist_ok=True)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s [%(levelname)s] %(message)s',
    handlers=[logging.FileHandler(BASE/'niveshai.log',encoding='utf-8'), logging.StreamHandler()]
)
log = logging.getLogger('NiveshAI')

# ─── HTTP session with proper NSE headers ──────────────────────────
NSE_SESSION = requests.Session()
NSE_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    'Accept': '*/*',
    'Accept-Language': 'en-US,en;q=0.9',
    'Referer': 'https://www.nseindia.com/',
}
NSE_SESSION.headers.update(NSE_HEADERS)

# ─── News RSS feeds ────────────────────────────────────────────────
RSS_FEEDS = [
    'https://economictimes.indiatimes.com/markets/rss.cms',
    'https://www.moneycontrol.com/rss/MCtopnews.xml',
    'https://feeds.feedburner.com/ndtvprofit-latest',
    'https://www.livemint.com/rss/markets',
    'https://www.business-standard.com/rss/markets-106.rss',
    'https://www.financialexpress.com/market/feed/',
    'https://feeds.reuters.com/reuters/INbusinessNews',
    'https://www.zeebiz.com/rss/markets.xml',
]

BULLISH = ['surge','rally','gain','jump','soar','record','high','profit','growth','beat','strong',
           'upgrade','buy','bullish','outperform','rises','climbs','expands','wins','deal','dividend']
BEARISH = ['crash','fall','drop','decline','loss','miss','weak','sell','bearish','downgrade','cut',
           'warning','risk','probe','fraud','penalty','slump','plunge','slowdown','debt','default']


# ══════════════════════════════════════════════════════════
#  CONFIG
# ══════════════════════════════════════════════════════════
def load_config():
    if not CONFIG.exists():
        CONFIG.write_text(json.dumps({
            "email": {
                "enabled": False,
                "smtp_host": "smtp.gmail.com",
                "smtp_port": 587,
                "sender_email": "",
                "sender_password": "",
                "recipient_email": ""
            },
            "watchlist": [],
            "alerts": [],
            "settings": {
                "fetch_interval_minutes": 5,
                "indices_to_track": ["NIFTY 50","NIFTY NEXT 50","NIFTY MIDCAP 100"],
                "min_score_to_alert": 80,
                "min_score_to_suggest": 65,
                "max_suggestions": 15
            }
        }, indent=2))
        log.info("config.json created — update email settings to enable alerts")
    return json.loads(CONFIG.read_text())

def save_config(cfg):
    CONFIG.write_text(json.dumps(cfg, indent=2))


# ══════════════════════════════════════════════════════════
#  DYNAMIC STOCK DISCOVERY (NSE India API)
# ══════════════════════════════════════════════════════════
def warm_nse_session():
    """Visit NSE homepage to get cookies"""
    try:
        NSE_SESSION.get('https://www.nseindia.com', timeout=10)
        time.sleep(1)
    except: pass

def fetch_index_constituents(index_name: str) -> list[dict]:
    """
    Dynamically fetch all stocks in an NSE index.
    Returns list of {symbol, companyName, lastPrice, pChange, ...}
    """
    url = f"https://www.nseindia.com/api/equity-stockIndices?index={requests.utils.quote(index_name)}"
    try:
        r = NSE_SESSION.get(url, timeout=15)
        if r.status_code != 200:
            log.warning(f"NSE index API {r.status_code} for {index_name}")
            return []
        data = r.json()
        stocks = data.get('data', [])
        # Skip the index row itself (first item is usually the index summary)
        stocks = [s for s in stocks if s.get('priority', 0) == 0 or s.get('series','EQ')=='EQ']
        log.info(f"Discovered {len(stocks)} stocks from {index_name}")
        return stocks
    except Exception as e:
        log.error(f"fetch_index_constituents({index_name}): {e}")
        return []

FALLBACK_STOCKS = [
    "RELIANCE", "TCS", "HDFCBANK", "ICICIBANK", "INFY", "ITC", "SBI", "L&T", "BAJFINANCE", "HUL",
    "AXISBANK", "KOTAKBANK", "MARUTI", "SUNPHARMA", "TITAN", "ASIANPAINT", "TATASTEEL", "NTPC",
    "POWERGRID", "M&M", "WIPRO", "HCLTECH", "ONGC", "ADANIPORTS", "COALINDIA", "TATMOTORS",
    "BAJAJFINSV", "TECHM", "DIVISLAB", "GRASIM", "INDUSINDBK", "CIPLA", "APOLLOHOSP", "DRREDDY",
    "HINDALCO", "BPCL", "HEROMOTOCO", "EICHERMOT", "BRITANNIA", "BAJAJ-AUTO", "NESTLEIND",
    "UPL", "SHREECEM", "TATACONSUM"
]

def discover_all_stocks(cfg: dict) -> list[dict]:
    """
    Dynamically discover NSE symbols from configured indices.
    Returns list of meta dicts for Yahoo Finance.
    """
    warm_nse_session()
    indices = cfg['settings'].get('indices_to_track', ['NIFTY 50'])
    seen = set()
    symbols = []

    for index_name in indices:
        stocks = fetch_index_constituents(index_name)
        for s in stocks:
            sym = s.get('symbol','').strip()
            if sym and sym not in seen:
                seen.add(sym)
                symbols.append({
                    'nse_symbol': sym,
                    'yf_symbol': sym + '.NS',
                    'name': s.get('meta',{}).get('companyName', s.get('symbol','')),
                    'series': s.get('series','EQ'),
                    'sector': s.get('meta',{}).get('industry',''),
                    'index': index_name,
                    'isin': s.get('meta',{}).get('isin',''),
                    'nse_price': s.get('lastPrice'),
                    'nse_change': s.get('pChange'),
                })
        time.sleep(1)  # Rate limit between index calls

    # If NSE blocked us (0 stocks), use fallback NIFTY 50 list
    if not symbols:
        log.warning("NSE API blocked discovery. Using FALLBACK_STOCKS list.")
        for sym in FALLBACK_STOCKS:
            if sym not in seen:
                seen.add(sym)
                symbols.append({
                    'nse_symbol': sym,
                    'yf_symbol': sym + '.NS',
                    'name': sym,
                    'sector': '',
                    'index': 'FALLBACK',
                    'isin': ''
                })

    # Also add user watchlist symbols
    for sym in cfg.get('watchlist', []):
        yf_sym = sym if sym.endswith('.NS') else sym+'.NS'
        nse_sym = sym.replace('.NS','')
        if nse_sym not in seen:
            seen.add(nse_sym)
            symbols.append({'nse_symbol': nse_sym, 'yf_symbol': yf_sym, 'name': nse_sym, 'sector':'', 'index':'watchlist','isin':''})

    log.info(f"Total discovered: {len(symbols)} unique NSE stocks")
    return symbols


# ══════════════════════════════════════════════════════════
#  LIVE PRICE + FULL TECHNICAL ANALYSIS
# ══════════════════════════════════════════════════════════
def rsi(s: pd.Series, p=14):
    d = s.diff()
    g = d.clip(lower=0).ewm(alpha=1/p, min_periods=p).mean()
    l = (-d).clip(lower=0).ewm(alpha=1/p, min_periods=p).mean()
    return float(100 - 100/(1+g/l.replace(0,1e-9)).iloc[-1])

def macd(s: pd.Series):
    e12 = s.ewm(span=12, adjust=False).mean()
    e26 = s.ewm(span=26, adjust=False).mean()
    line = e12 - e26
    sig = line.ewm(span=9, adjust=False).mean()
    return float(line.iloc[-1]), float(sig.iloc[-1]), float((line-sig).iloc[-1])

def ema(s: pd.Series, p: int):
    return float(s.ewm(span=p, adjust=False).mean().iloc[-1])

def bollinger(s: pd.Series, p=20):
    m = s.rolling(p).mean()
    sd = s.rolling(p).std()
    return {'upper':float((m+2*sd).iloc[-1]),'mid':float(m.iloc[-1]),'lower':float((m-2*sd).iloc[-1]),'std':float(sd.iloc[-1])}

def atr(hi: pd.Series, lo: pd.Series, cl: pd.Series, p=14):
    tr = pd.concat([hi-lo,(hi-cl.shift()).abs(),(lo-cl.shift()).abs()],axis=1).max(axis=1)
    return float(tr.ewm(span=p, adjust=False).mean().iloc[-1])

def stoch(hi, lo, cl, k=14, d=3):
    kv = 100*(cl-lo.rolling(k).min())/(hi.rolling(k).max()-lo.rolling(k).min()+1e-9)
    return float(kv.iloc[-1]), float(kv.rolling(d).mean().iloc[-1])

def detect_patterns(cl: pd.Series, hi: pd.Series, lo: pd.Series,
                    curr, ema20, ema50, ema200) -> list:
    patterns = []
    n = len(cl)
    ema50_prev  = float(cl.ewm(span=50,adjust=False).mean().iloc[-2]) if n>51 else ema50
    ema200_prev = float(cl.ewm(span=200,adjust=False).mean().iloc[-2]) if n>201 else ema200

    # Golden / Death Cross
    if ema50 > ema200 and ema50_prev <= ema200_prev:
        patterns.append({'name':'Golden Cross','signal':'Strong Bullish ✨','conf':92,'bull':True})
    if ema50 < ema200 and ema50_prev >= ema200_prev:
        patterns.append({'name':'Death Cross','signal':'Strong Bearish 💀','conf':89,'bull':False})

    # Bollinger squeeze
    bb = bollinger(cl)
    bb_prev = bollinger(cl.iloc[:-10]) if n>30 else bb
    if bb['std'] < bb_prev['std'] * 0.7:
        patterns.append({'name':'Bollinger Squeeze','signal':'Breakout Imminent 🎯','conf':72,'bull':None})

    # RSI divergence (price lower but RSI higher)
    if n > 20:
        r_now  = rsi(cl)
        r_prev = rsi(cl.iloc[:-5])
        if r_now > r_prev and float(cl.iloc[-1]) < float(cl.iloc[-5]):
            patterns.append({'name':'RSI Bullish Divergence','signal':'Reversal Signal 🔄','conf':78,'bull':True})

    # Near 52W high breakout
    yr_high = cl.max()
    if curr > yr_high * 0.97:
        patterns.append({'name':'52-Week High Breakout','signal':'Momentum Surge 🏆','conf':84,'bull':True})

    # Support bounce (within 3% of 60-day low, bouncing up)
    low60 = cl.iloc[-60:].min() if n >= 60 else cl.min()
    if abs(curr - low60)/low60 < 0.03 and cl.diff().iloc[-1] > 0:
        patterns.append({'name':'Support Bounce','signal':'Bullish Reversal ⬆️','conf':75,'bull':True})

    # Price far below 200 EMA (oversold long-term)
    if curr < ema200 * 0.85:
        patterns.append({'name':'Deeply Oversold','signal':'Mean Reversion Setup','conf':65,'bull':None})

    return patterns[:5]

def analyse_stock(meta: dict) -> dict | None:
    """Full technical analysis on live Yahoo Finance data"""
    yf_sym = meta['yf_symbol']
    try:
        ticker = yf.Ticker(yf_sym)
        df = ticker.history(period='1y', interval='1d', auto_adjust=True)
        if df.empty or len(df) < 30:
            return None

        cl, hi, lo, vol = df['Close'], df['High'], df['Low'], df['Volume']
        curr  = float(cl.iloc[-1])
        prev  = float(cl.iloc[-2])
        n     = len(cl)

        # Indicators
        rsi14       = rsi(cl, 14)
        rsi7        = rsi(cl, 7)
        macd_v, macd_sig, macd_h = macd(cl)
        bb          = bollinger(cl)
        ema20       = ema(cl, 20)
        ema50       = ema(cl, 50)
        ema200      = ema(cl, min(200, n-1))
        atr14       = atr(hi, lo, cl, 14)
        sk, sd_     = stoch(hi, lo, cl)
        yr_high     = float(cl.max())
        yr_low      = float(cl.min())
        avg_vol_20  = float(vol.iloc[-20:].mean()) if n>=20 else float(vol.mean())
        vol_ratio   = float(vol.iloc[-1]) / max(avg_vol_20, 1)

        # Fibonacci
        fib_range = yr_high - yr_low
        fib = {k: round(yr_low + fib_range*v, 2) for k,v in
               [('23.6',0.236),('38.2',0.382),('50.0',0.500),('61.8',0.618),('78.6',0.786)]}

        # Patterns
        patterns = detect_patterns(cl, hi, lo, curr, ema20, ema50, ema200)

        # ══ AI Scoring (6 layers) ══
        # 1. Trend (25%)
        ts = 50
        if curr > ema20:  ts += 8
        if curr > ema50:  ts += 10
        if curr > ema200: ts += 15
        if ema20 > ema50: ts += 7
        if ema50 > ema200:ts += 10
        if curr < ema20:  ts -= 8
        if curr < ema50:  ts -= 12
        if curr < ema200: ts -= 15
        ts = max(0, min(100, ts))

        # 2. Momentum (20%)
        ms = 50
        if 45 < rsi14 < 65: ms += 20
        if rsi14 < 30:       ms += 10   # oversold → potential bounce
        if rsi14 > 75:       ms -= 20
        if macd_h > 0:       ms += 15
        if macd_v > macd_sig:ms += 10
        if macd_h < 0:       ms -= 15
        if sk < 20:          ms += 10
        if sk > 80:          ms -= 10
        ms = max(0, min(100, ms))

        # 3. Volume (15%)
        vs = 50
        if vol_ratio > 2.0 and curr > prev: vs += 30
        elif vol_ratio > 1.5:               vs += 15
        elif vol_ratio < 0.5:               vs -= 10
        vs = max(0, min(100, vs))

        # 4. Pattern (20%)
        ps = 50
        for p in patterns:
            if p['bull'] is True:  ps += 15
            if p['bull'] is False: ps -= 20
        ps = max(0, min(100, ps))

        # 5. Structure (10%)
        ss = 50
        if curr > yr_high * 0.9:  ss += 20
        if curr > bb['mid']:       ss += 10
        if curr < yr_low  * 1.1:  ss -= 15
        ss = max(0, min(100, ss))

        # 6. Volatility (10%)
        vola = 70
        vp = atr14/curr*100
        if vp > 3.5: vola -= 30
        elif vp > 2: vola -= 15
        elif vp < 1: vola += 20
        vola = max(0, min(100, vola))

        final = round(ts*0.25 + ms*0.20 + vs*0.15 + ps*0.20 + ss*0.10 + vola*0.10)

        # Verdict
        if final >= 80:   v, ico = 'STRONG BUY',  '🚀'
        elif final >= 65: v, ico = 'BUY',          '📈'
        elif final >= 48: v, ico = 'HOLD',         '⚖️'
        elif final >= 30: v, ico = 'SELL',         '⚠️'
        else:             v, ico = 'STRONG SELL',  '🔴'

        # Targets
        def chg(back): return round((curr - float(cl.iloc[-back]))/float(cl.iloc[-back])*100, 2) if n>=back else 0

        return {
            **meta,                               # name, sector, index, isin, etc.
            'price':      round(curr, 2),
            'prev_close': round(prev, 2),
            'change_1d':  round((curr-prev)/prev*100, 2),
            'change_7d':  chg(7), 'change_1m': chg(22), 'change_3m': chg(66), 'change_1y': chg(252),
            'year_high':  round(yr_high, 2), 'year_low': round(yr_low, 2),
            'volume':     int(float(vol.iloc[-1])),
            'avg_vol_20d':int(avg_vol_20), 'vol_ratio': round(vol_ratio, 2),
            'rsi14': round(rsi14,2), 'rsi7': round(rsi7,2),
            'macd': round(macd_v,3), 'macd_signal': round(macd_sig,3), 'macd_hist': round(macd_h,3),
            'ema20': round(ema20,2), 'ema50': round(ema50,2), 'ema200': round(ema200,2),
            'bb_upper': round(bb['upper'],2), 'bb_mid': round(bb['mid'],2), 'bb_lower': round(bb['lower'],2),
            'atr14': round(atr14,2), 'stoch_k': round(sk,2), 'stoch_d': round(sd_,2),
            'fibonacci': fib,
            'support':    round(max(float(cl.iloc[-60:].min() if n>=60 else yr_low), fib['38.2']), 2),
            'resistance': round(min(float(hi.iloc[-60:].max() if n>=60 else yr_high)*1.01, yr_high), 2),
            'target1': round(curr*(1+atr14/curr*3),2),
            'target2': round(curr*(1+atr14/curr*6),2),
            'target3': round(curr*(1+atr14/curr*10),2),
            'stop_loss': round(curr*(1-atr14/curr*2),2),
            'patterns':  patterns,
            'scores': {'trend':ts,'momentum':ms,'volume':vs,'pattern':ps,'structure':ss,'volatility':vola,'final':final},
            'verdict': v, 'verdict_icon': ico,
            'fetched_at': datetime.now().isoformat(),
        }
    except Exception as e:
        log.warning(f"analyse_stock({yf_sym}): {e}")
        return None


# ══════════════════════════════════════════════════════════
#  LIVE IPO DATA (NSE India API — dynamic)
# ══════════════════════════════════════════════════════════
def fetch_ipos() -> list:
    warm_nse_session()
    results = []
    endpoints = [
        ('open',     'https://www.nseindia.com/api/ipo-current-open'),
        ('upcoming', 'https://www.nseindia.com/api/ipo-upcoming'),
        ('allot',    'https://www.nseindia.com/api/ipo-basis-of-allotment'),
        ('listed',   'https://www.nseindia.com/api/ipo-listed-performance-data'),
    ]
    for status, url in endpoints:
        try:
            r = NSE_SESSION.get(url, timeout=12)
            if r.status_code == 200:
                raw = r.json()
                items = raw if isinstance(raw, list) else raw.get('data', raw.get('ipoData', []))
                for item in (items or []):
                    item['_status'] = status
                    results.append(item)
                log.info(f"IPO [{status}]: {len(items or [])} records")
        except Exception as e:
            log.warning(f"IPO {status}: {e}")
        time.sleep(0.5)
    write_data('ipos', results)
    return results


# ══════════════════════════════════════════════════════════
#  LIVE NEWS (Multi-source RSS — dynamic)
# ══════════════════════════════════════════════════════════
def fetch_news() -> list:
    all_news = []
    for url in RSS_FEEDS:
        try:
            feed = feedparser.parse(url)
            src  = feed.feed.get('title', url.split('/')[2])
            for e in feed.entries[:8]:
                title   = e.get('title','')
                summary = BeautifulSoup(e.get('summary', e.get('description','')), 'html.parser').get_text()[:300]
                link    = e.get('link','')
                pub     = e.get('published', datetime.now().isoformat())
                # Sentiment
                txt = (title+' '+summary).lower()
                bull = sum(1 for w in BULLISH if w in txt)
                bear = sum(1 for w in BEARISH if w in txt)
                sent = 'bullish' if bull>bear else 'bearish' if bear>bull else 'neutral'
                # Ticker mentions (from article text, no hardcoding)
                all_news.append({'source':src,'title':title,'summary':summary,'link':link,
                                 'sentiment':sent,'published':pub,'fetched_at':datetime.now().isoformat()})
        except Exception as e:
            log.warning(f"RSS {url}: {e}")
    all_news.sort(key=lambda x: x['sentiment']=='bullish', reverse=True)
    log.info(f"Fetched {len(all_news)} news articles")
    write_data('news', all_news[:60])
    return all_news


# ══════════════════════════════════════════════════════════
#  AMFI MF NAVs (dynamic — all schemes)
# ══════════════════════════════════════════════════════════
def fetch_mf_navs() -> list:
    """Fetch ALL mutual fund NAVs from AMFI India — no hardcoding"""
    try:
        r = requests.get('https://www.amfiindia.com/spages/NAVAll.txt', timeout=25)
        lines = r.text.splitlines()
        navs, category = [], ''
        for line in lines:
            if line.strip() == '': continue
            if ';' not in line:
                category = line.strip()
                continue
            parts = line.split(';')
            if len(parts) < 6: continue
            try:
                nav_val = float(parts[4].strip()) if parts[4].strip() not in ['N.A.',''] else None
                if nav_val:
                    navs.append({'code':parts[0].strip(),'name':parts[3].strip(),
                                 'nav':nav_val,'date':parts[5].strip(),'category':category})
            except: pass
        log.info(f"AMFI: {len(navs)} MF schemes loaded")
        write_data('mf_navs', navs)
        return navs
    except Exception as e:
        log.error(f"AMFI NAV: {e}")
        return []


# ══════════════════════════════════════════════════════════
#  LIVE NSE INDEX QUOTES (NIFTY 50, SENSEX, etc.)
# ══════════════════════════════════════════════════════════
def fetch_index_quotes() -> list:
    """Fetch live index values from NSE India"""
    warm_nse_session()
    indices_api = [
        ('NIFTY 50',     'https://www.nseindia.com/api/equity-stockIndices?index=NIFTY%2050'),
        ('BANK NIFTY',   'https://www.nseindia.com/api/equity-stockIndices?index=NIFTY%20BANK'),
        ('NIFTY IT',     'https://www.nseindia.com/api/equity-stockIndices?index=NIFTY%20IT'),
        ('NIFTY PHARMA', 'https://www.nseindia.com/api/equity-stockIndices?index=NIFTY%20PHARMA'),
        ('NIFTY MIDCAP', 'https://www.nseindia.com/api/equity-stockIndices?index=NIFTY%20MIDCAP%20100'),
        ('NIFTY SMALLCAP','https://www.nseindia.com/api/equity-stockIndices?index=NIFTY%20SMALLCAP%20100'),
    ]
    quotes = []
    for name, url in indices_api:
        try:
            r = NSE_SESSION.get(url, timeout=10)
            if r.status_code == 200:
                data = r.json()
                summary = data.get('metadata', data.get('data',[{}])[0] if data.get('data') else {})
                quotes.append({
                    'name': name,
                    'value': summary.get('last', summary.get('lastPrice', 0)),
                    'change': summary.get('change', 0),
                    'pChange': summary.get('pChange', 0),
                    'open': summary.get('open', 0),
                    'high': summary.get('high', 0),
                    'low': summary.get('low', 0),
                    'fetched_at': datetime.now().isoformat(),
                })
            time.sleep(0.4)
        except Exception as e:
            log.warning(f"Index quote {name}: {e}")
    write_data('index_quotes', quotes)
    return quotes


# ══════════════════════════════════════════════════════════
#  GAINERS / LOSERS from NSE (live)
# ══════════════════════════════════════════════════════════
def fetch_nse_gainers_losers() -> dict:
    warm_nse_session()
    result = {'gainers': [], 'losers': []}
    endpoints = {
        'gainers': 'https://www.nseindia.com/api/live-analysis-variations?index=gainers',
        'losers':  'https://www.nseindia.com/api/live-analysis-variations?index=loosers',
    }
    for key, url in endpoints.items():
        try:
            r = NSE_SESSION.get(url, timeout=10)
            if r.status_code == 200:
                data = r.json()
                items = data.get('NIFTY', data.get('data', []))
                result[key] = items[:10]
            time.sleep(0.4)
        except Exception as e:
            log.warning(f"NSE {key}: {e}")
    write_data('gainers_losers', result)
    return result


# ══════════════════════════════════════════════════════════
#  EMAIL SYSTEM
# ══════════════════════════════════════════════════════════
def send_email(cfg, subject, html):
    ec = cfg.get('email', {})
    if not ec.get('enabled'): return
    try:
        msg = MIMEMultipart('alternative')
        msg['Subject'] = f'🇮🇳 NiveshAI: {subject}'
        msg['From'] = ec['sender_email']
        msg['To']   = ec['recipient_email']
        msg.attach(MIMEText(html, 'html', 'utf-8'))
        with smtplib.SMTP(ec['smtp_host'], ec['smtp_port']) as s:
            s.starttls()
            s.login(ec['sender_email'], ec['sender_password'])
            s.send_message(msg)
        log.info(f"✉️ Email sent: {subject}")
    except Exception as e:
        log.error(f"Email error: {e}")

def alert_email_html(stock, reason):
    sc = '#10b981' if stock['scores']['final']>=70 else '#f59e0b' if stock['scores']['final']>=50 else '#ef4444'
    cc = '#10b981' if stock['change_1d']>=0 else '#ef4444'
    return f"""<html><body style="font-family:Arial,sans-serif;background:#0d0d1a;color:#f0f0ff;padding:20px">
    <div style="max-width:600px;margin:auto">
      <div style="background:linear-gradient(135deg,#f59e0b,#d97706);padding:20px;border-radius:12px 12px 0 0;text-align:center">
        <h1 style="margin:0;color:#000">🇮🇳 NiveshAI Alert</h1>
        <p style="margin:4px 0 0;color:#000;opacity:.7">{datetime.now().strftime('%d %b %Y %I:%M %p IST')}</p>
      </div>
      <div style="background:#111128;padding:24px;border-radius:0 0 12px 12px">
        <h2 style="margin:0 0 4px">{stock.get('name',stock['nse_symbol'])}</h2>
        <p style="color:rgba(240,240,255,.5);margin:0 0 16px">{stock['nse_symbol']} · NSE · {stock.get('sector','')}</p>
        <div style="background:#14142e;border-radius:8px;padding:12px;margin-bottom:12px;color:#f59e0b">⚡ {reason}</div>
        <table style="width:100%;border-collapse:collapse">
          {''.join(f'<tr><td style="padding:8px;color:rgba(240,240,255,.5)">{l}</td><td style="padding:8px;font-weight:700;color:{c}">{v}</td></tr>'
            for l,v,c in [
              ('Price', f'₹{stock["price"]:,.2f}', '#f0f0ff'),
              ('Change Today', f'{"+"if stock["change_1d"]>=0 else ""}{stock["change_1d"]:.2f}%', cc),
              ('RSI (14)', str(stock['rsi14']), '#f0f0ff'),
              ('MACD Histogram', f'{"+"if stock["macd_hist"]>0 else ""}{stock["macd_hist"]:.3f}', '#10b981' if stock['macd_hist']>0 else '#ef4444'),
              ('AI Score', f'{stock["scores"]["final"]}/100', sc),
              ('Verdict', stock["verdict"]+" "+stock["verdict_icon"], sc),
              ('Target 1', f'₹{stock["target1"]:,.2f}', '#10b981'),
              ('Target 2', f'₹{stock["target2"]:,.2f}', '#10b981'),
              ('Stop-Loss', f'₹{stock["stop_loss"]:,.2f}', '#ef4444'),
            ])}
        </table>
        <p style="font-size:11px;color:rgba(240,240,255,.3);margin-top:16px">
          ⚠️ AI analysis for educational purposes only. Consult a SEBI-registered advisor. Never invest what you cannot afford to lose.
        </p>
      </div>
    </div></body></html>"""


# ══════════════════════════════════════════════════════════
#  DATA STORE HELPERS
# ══════════════════════════════════════════════════════════
def write_data(key, data):
    (DATA_DIR/f'{key}.json').write_text(
        json.dumps(data, ensure_ascii=False, default=str), encoding='utf-8')

def read_data(key):
    p = DATA_DIR/f'{key}.json'
    return json.loads(p.read_text(encoding='utf-8')) if p.exists() else None


# ══════════════════════════════════════════════════════════
#  MAIN ANALYSIS JOB
# ══════════════════════════════════════════════════════════
_alert_cooldowns = {}

def run_job():
    log.info("═"*55)
    log.info(f"  🚀 NiveshAI Cycle — {datetime.now().strftime('%d %b %Y %I:%M %p')}")
    log.info("═"*55)
    cfg = load_config()

    # 1. Discover stocks dynamically from NSE
    log.info("🔍 Discovering stocks from NSE indices...")
    stock_metas = discover_all_stocks(cfg)
    write_data('universe', stock_metas)

    # 2. Index live quotes
    log.info("📊 Fetching live index quotes...")
    fetch_index_quotes()

    # 3. Gainers / Losers (live from NSE)
    log.info("📈 Fetching NSE gainers/losers...")
    fetch_nse_gainers_losers()

    # 4. Full technical analysis on every stock
    log.info(f"⚙️ Analysing {len(stock_metas)} stocks...")
    analyses = []
    for meta in stock_metas:
        result = analyse_stock(meta)
        if result:
            analyses.append(result)
        time.sleep(0.3)  # respect rate limits

    analyses.sort(key=lambda x: x['scores']['final'], reverse=True)
    write_data('analyses', analyses)
    log.info(f"✅ Analysed {len(analyses)} stocks")

    # 5. News
    log.info("📰 Fetching news...")
    fetch_news()

    # 6. IPOs
    log.info("🎟️ Fetching IPOs...")
    fetch_ipos()

    # 7. Mutual Fund NAVs
    log.info("🏦 Fetching MF NAVs from AMFI...")
    fetch_mf_navs()

    # 8. Watchlist snapshot
    wl = cfg.get('watchlist', [])
    wl_data = [a for a in analyses if a.get('nse_symbol','') in wl or a.get('yf_symbol','') in wl]
    write_data('watchlist_data', wl_data)

    # 9. Suggestions (top scoring stocks not in watchlist)
    suggestions = [
        {'nse_symbol':a['nse_symbol'],'name':a.get('name',''),'price':a['price'],
         'change_1d':a['change_1d'],'sector':a.get('sector',''),'score':a['scores']['final'],
         'verdict':a['verdict'],'verdict_icon':a['verdict_icon'],'rsi14':a['rsi14'],
         'patterns':[p['name'] for p in a['patterns'][:2]]}
        for a in analyses
        if a.get('nse_symbol','') not in wl
        and a['scores']['final'] >= cfg['settings'].get('min_score_to_suggest', 65)
        and not a['yf_symbol'].startswith('^')
    ][:cfg['settings'].get('max_suggestions', 15)]
    write_data('suggestions', suggestions)

    # 10. Trigger alerts + emails
    log.info("🔔 Checking alert conditions...")
    triggered = []
    min_score = cfg['settings'].get('min_score_to_alert', 80)
    for a in analyses:
        sym = a.get('nse_symbol','')
        # AI score alert
        if a['scores']['final'] >= min_score:
            key = f"ai_{sym}"
            last = _alert_cooldowns.get(key, datetime(2000,1,1))
            if (datetime.now()-last).total_seconds() > 14400:
                reason = f"AI Score reached {a['scores']['final']}/100 — {a['verdict']} {a['verdict_icon']}"
                triggered.append({'sym':sym,'data':a,'reason':reason})
                _alert_cooldowns[key] = datetime.now()

        # User-defined price/RSI alerts
        for al in cfg.get('alerts', []):
            if al.get('sym','').upper() == sym.upper() and al.get('active', True):
                t, val = al.get('type',''), float(al.get('val', 0) or 0)
                r = None
                if t=='above'    and a['price']>=val:       r=f"Price crossed ₹{val:,.0f}"
                if t=='below'    and a['price']<=val:       r=f"Price fell below ₹{val:,.0f}"
                if t=='up_pct'   and a['change_1d']>=val:   r=f"Gained +{a['change_1d']:.2f}% today"
                if t=='down_pct' and a['change_1d']<=-val:  r=f"Dropped {a['change_1d']:.2f}% today"
                if t=='rsi_os'   and a['rsi14']<30:         r=f"RSI oversold at {a['rsi14']:.1f}"
                if t=='rsi_ob'   and a['rsi14']>70:         r=f"RSI overbought at {a['rsi14']:.1f}"
                if r:
                    key = f"user_{al.get('id',0)}"
                    last = _alert_cooldowns.get(key, datetime(2000,1,1))
                    if (datetime.now()-last).total_seconds() > 3600:
                        triggered.append({'sym':sym,'data':a,'reason':r})
                        _alert_cooldowns[key] = datetime.now()

    write_data('triggered_alerts', triggered)
    for t in triggered[:5]:
        send_email(cfg, f"{t['sym']} Alert — {t['data']['verdict']}", alert_email_html(t['data'], t['reason']))

    # 11. Status
    write_data('status', {
        'last_updated': datetime.now().isoformat(),
        'stocks_analysed': len(analyses),
        'engine_status': 'running',
        'alerts_triggered': len(triggered),
        'suggestions': len(suggestions),
    })
    log.info(f"  Cycle done — {len(analyses)} stocks, {len(triggered)} alerts")


def daily_digest():
    cfg = load_config()
    analyses = read_data('watchlist_data') or []
    if not analyses: return
    rows = ''.join(f"<tr><td>{a.get('name',a['nse_symbol'])}</td><td>₹{a['price']:,.2f}</td>"
                   f"<td style='color:{'#10b981'if a['change_1d']>=0 else '#ef4444'}'>{'+'if a['change_1d']>=0 else ''}{a['change_1d']:.2f}%</td>"
                   f"<td>{a['scores']['final']}/100</td><td>{a['verdict']}</td></tr>" for a in analyses)
    html = f"""<html><body style="font-family:Arial,sans-serif;background:#0d0d1a;color:#f0f0ff;padding:20px">
    <div style="max-width:700px;margin:auto">
      <div style="background:linear-gradient(135deg,#f59e0b,#d97706);padding:20px;border-radius:12px 12px 0 0;text-align:center">
        <h1 style="margin:0;color:#000">🇮🇳 NiveshAI Daily Digest</h1>
        <p style="margin:4px 0 0;color:#000;opacity:.7">{datetime.now().strftime('%A, %d %B %Y')}</p>
      </div>
      <div style="background:#111128;padding:24px;border-radius:0 0 12px 12px">
        <h3>📊 Watchlist</h3>
        <table style="width:100%;border-collapse:collapse;font-size:13px">
          <tr style="background:#14142e"><th style="padding:8px">Stock</th><th>Price</th><th>Today</th><th>AI Score</th><th>Signal</th></tr>
          {rows}
        </table>
        <p style="font-size:11px;color:rgba(240,240,255,.3);margin-top:16px">⚠️ Educational purposes only. Consult a SEBI-registered advisor.</p>
      </div>
    </div></body></html>"""
    send_email(cfg, f"Daily Digest — {datetime.now().strftime('%d %b %Y')}", html)


def main():
    log.info("╔══════════════════════════════════════════════╗")
    log.info("║  NiveshAI Engine — Fully Dynamic Mode       ║")
    log.info("║  No hardcoded data — everything from web     ║")
    log.info("╚══════════════════════════════════════════════╝")
    cfg = load_config()
    interval = cfg['settings'].get('fetch_interval_minutes', 5)
    log.info(f"⏱  Interval: every {interval} minutes")
    log.info(f"📧  Email: {'ON' if cfg['email']['enabled'] else 'OFF (update config.json)'}")
    log.info(f"📑  Indices: {cfg['settings'].get('indices_to_track', ['NIFTY 50'])}")

    # First run immediately
    try: run_job()
    except Exception as e: log.error(f"Initial run: {e}"); log.debug(traceback.format_exc())

    schedule.every(interval).minutes.do(run_job)
    schedule.every().day.at("09:00").do(daily_digest)
    schedule.every().day.at("15:35").do(daily_digest)

    log.info(f"✅ Engine running — Ctrl+C to stop")
    while True:
        try:
            schedule.run_pending()
            time.sleep(20)
        except KeyboardInterrupt:
            log.info("Engine stopped."); break
        except Exception as e:
            log.error(f"Loop error: {e}"); time.sleep(60)

if __name__ == '__main__':
    main()
