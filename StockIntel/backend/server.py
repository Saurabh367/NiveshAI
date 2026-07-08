#!/usr/bin/env python3
"""
NiveshAI API Server — serves engine data to the frontend
"""
import json, time
from pathlib import Path
from flask import Flask, jsonify, request
from flask_cors import CORS

app = Flask(__name__)
CORS(app)

BASE     = Path(__file__).parent
DATA_DIR = BASE / 'data'
CONFIG   = BASE / 'config.json'

def read(key):
    p = DATA_DIR / f'{key}.json'
    return json.loads(p.read_text(encoding='utf-8')) if p.exists() else None

def cfg():
    return json.loads(CONFIG.read_text()) if CONFIG.exists() else {}

def success(data):
    return jsonify({'ok': True, 'data': data, 'ts': time.time()})

def error(msg, code=400):
    return jsonify({'ok': False, 'error': msg}), code

# ── Status ──────────────────────────────────────────────
@app.route('/api/status')
def status():
    s = read('status') or {}
    s['server'] = 'running'
    return success(s)

# ── Live stock universe (from NSE, dynamic) ─────────────
@app.route('/api/universe')
def universe():
    return success(read('universe') or [])

# ── All analyses ────────────────────────────────────────
@app.route('/api/analyses')
def analyses():
    data = read('analyses') or []
    limit = int(request.args.get('limit', 200))
    return success(data[:limit])

# ── Single stock analysis ───────────────────────────────
@app.route('/api/analyse/<symbol>')
def analyse_one(symbol):
    """Return cached analysis for one symbol, or run fresh if missing"""
    sym = symbol.upper().replace('-','.')
    all_a = read('analyses') or []
    match = next((a for a in all_a if a.get('nse_symbol','').upper()==sym or a.get('yf_symbol','').upper()==sym+'.NS'), None)
    if match:
        return success(match)
    # Try to run fresh analysis on demand
    try:
        import sys
        sys.path.insert(0, str(BASE))
        from engine import analyse_stock
        result = analyse_stock({'nse_symbol':sym,'yf_symbol':sym+'.NS','name':sym,'sector':'','index':'search','isin':''})
        if result:
            return success(result)
    except Exception as e:
        pass
    return error(f"Symbol {sym} not found or analysis failed", 404)

# ── Historical Data (for charts) ────────────────────────
@app.route('/api/history/<symbol>')
def history(symbol):
    sym = symbol.upper().replace('-','.')
    yf_sym = sym if sym.endswith('.NS') else f"{sym}.NS"
    try:
        import yfinance as yf
        ticker = yf.Ticker(yf_sym)
        df = ticker.history(period='2y', interval='1d')
        if df.empty:
            return error("No data found")
        data = []
        for date, row in df.iterrows():
            data.append({
                'time': date.strftime('%Y-%m-%d'),
                'open': row['Open'],
                'high': row['High'],
                'low': row['Low'],
                'close': row['Close'],
                'value': row['Volume']
            })
        return success(data)
    except Exception as e:
        return error(str(e))


# ── Watchlist ───────────────────────────────────────────
@app.route('/api/watchlist', methods=['GET','POST','DELETE'])
def watchlist():
    c = cfg()
    wl = c.get('watchlist', [])
    if request.method == 'GET':
        data = read('watchlist_data') or []
        return success({'symbols': wl, 'analyses': data})
    if request.method == 'POST':
        body = request.get_json() or {}
        sym = body.get('symbol','').upper()
        if sym and sym not in wl:
            wl.append(sym)
            c['watchlist'] = wl
            CONFIG.write_text(json.dumps(c, indent=2))
        return success({'watchlist': wl})
    if request.method == 'DELETE':
        body = request.get_json() or {}
        sym = body.get('symbol','').upper()
        c['watchlist'] = [s for s in wl if s.upper() != sym]
        CONFIG.write_text(json.dumps(c, indent=2))
        return success({'watchlist': c['watchlist']})

# ── Alerts CRUD ─────────────────────────────────────────
@app.route('/api/alerts', methods=['GET','POST','DELETE'])
def alerts():
    c = cfg()
    al = c.get('alerts', [])
    if request.method == 'GET':
        triggered = read('triggered_alerts') or []
        return success({'alerts': al, 'triggered': triggered})
    if request.method == 'POST':
        body = request.get_json() or {}
        new_alert = {
            'id': int(time.time()*1000),
            'sym': body.get('sym','').upper(),
            'type': body.get('type','above'),
            'val': body.get('val', 0),
            'active': True,
            'created': __import__('datetime').datetime.now().isoformat()
        }
        al.insert(0, new_alert)
        c['alerts'] = al
        CONFIG.write_text(json.dumps(c, indent=2))
        return success(new_alert)
    if request.method == 'DELETE':
        body = request.get_json() or {}
        aid = body.get('id')
        c['alerts'] = [a for a in al if a.get('id') != aid]
        CONFIG.write_text(json.dumps(c, indent=2))
        return success({'deleted': aid})

# ── Index quotes ─────────────────────────────────────────
@app.route('/api/indices')
def indices():
    return success(read('index_quotes') or [])

# ── Gainers / Losers ──────────────────────────────────────
@app.route('/api/gainers-losers')
def gainers_losers():
    gl = read('gainers_losers') or {}
    analyses = read('analyses') or []
    # Also compute from our analyses
    valid = [a for a in analyses if not a.get('yf_symbol','').startswith('^')]
    by_gain = sorted(valid, key=lambda x: x.get('change_1d',0), reverse=True)
    return success({
        'nse_gainers': gl.get('gainers', []),
        'nse_losers': gl.get('losers', []),
        'ai_top_gainers': by_gain[:10],
        'ai_top_losers': by_gain[-10:][::-1],
    })

# ── News ─────────────────────────────────────────────────
@app.route('/api/news')
def news():
    sentiment = request.args.get('sentiment')
    data = read('news') or []
    if sentiment:
        data = [n for n in data if n.get('sentiment') == sentiment]
    return success(data)

# ── IPOs ─────────────────────────────────────────────────
@app.route('/api/ipos')
def ipos():
    data = read('ipos') or []
    status = request.args.get('status')
    if status:
        data = [i for i in data if i.get('_status') == status]
    return success(data)

# ── MF NAVs ──────────────────────────────────────────────
@app.route('/api/mf')
def mf():
    data = read('mf_navs') or []
    q = request.args.get('q','').lower()
    cat = request.args.get('category','').lower()
    if q:
        data = [m for m in data if q in m.get('name','').lower()]
    if cat:
        data = [m for m in data if cat in m.get('category','').lower()]
    limit = int(request.args.get('limit', 50))
    return success(data[:limit])

# ── Suggestions (AI watchlist picks) ─────────────────────
@app.route('/api/suggestions')
def suggestions():
    return success(read('suggestions') or [])

# ── Scanner (filter analyses by params) ─────────────────
@app.route('/api/scanner')
def scanner():
    data = read('analyses') or []
    min_score = int(request.args.get('min_score', 0))
    max_score = int(request.args.get('max_score', 100))
    rsi_min   = float(request.args.get('rsi_min', 0))
    rsi_max   = float(request.args.get('rsi_max', 100))
    signal    = request.args.get('signal','')
    sector    = request.args.get('sector','').lower()
    macd_dir  = request.args.get('macd','')

    results = [
        a for a in data
        if min_score <= a['scores']['final'] <= max_score
        and rsi_min <= a.get('rsi14',50) <= rsi_max
        and (not signal  or a.get('verdict','').startswith(signal.upper()))
        and (not sector  or sector in a.get('sector','').lower())
        and (not macd_dir or (macd_dir=='bullish') == (a.get('macd_hist',0) > 0))
        and not a.get('yf_symbol','').startswith('^')
    ]
    return success(results)

# ── Email config update ───────────────────────────────────
@app.route('/api/config/email', methods=['POST'])
def update_email():
    c = cfg()
    body = request.get_json() or {}
    c['email'].update(body)
    CONFIG.write_text(json.dumps(c, indent=2))
    return success({'email_configured': True})

# ── Settings update ────────────────────────────────────────
@app.route('/api/config/settings', methods=['POST'])
def update_settings():
    c = cfg()
    body = request.get_json() or {}
    c['settings'].update(body)
    CONFIG.write_text(json.dumps(c, indent=2))
    return success(c['settings'])

# ── Search ─────────────────────────────────────────────────
@app.route('/api/search')
def search():
    q = request.args.get('q','').lower()
    if not q or len(q) < 1:
        return success([])
    universe = read('universe') or []
    analyses = read('analyses') or []
    # Merge universe info with analyses
    ana_map = {a.get('nse_symbol',''): a for a in analyses}
    results = []
    for u in universe:
        sym = u.get('nse_symbol','')
        name = u.get('name','')
        if q in sym.lower() or q in name.lower():
            a = ana_map.get(sym, {})
            results.append({
                'nse_symbol': sym,
                'name': name,
                'sector': u.get('sector',''),
                'index': u.get('index',''),
                'price': a.get('price'),
                'change_1d': a.get('change_1d'),
                'score': a.get('scores',{}).get('final'),
                'verdict': a.get('verdict'),
            })
    return success(results[:10])

@app.route('/api/logs')
def logs():
    try:
        log_file = BASE / 'niveshai.log'
        if log_file.exists():
            content = log_file.read_text(encoding='utf-8')
            return f"<pre>{content}</pre>"
        else:
            return "Log file not found."
    except Exception as e:
        return str(e)

if __name__ == '__main__':
    print("🚀 NiveshAI API Server starting on http://localhost:5001")
    app.run(host='0.0.0.0', port=5001, debug=False)
