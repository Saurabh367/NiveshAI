// Technical Analysis Library — all computed dynamically from live price data

export interface TAResult {
  rsi14: number
  rsi7: number
  macd: number
  macdSignal: number
  macdHist: number
  ema20: number
  ema50: number
  ema200: number
  bbUpper: number
  bbMid: number
  bbLower: number
  bbStd: number
  atr14: number
  stochK: number
  stochD: number
  yearHigh: number
  yearLow: number
  volRatio: number
  patterns: Pattern[]
  scores: Scores
  targets: Targets
  fibonacci: Record<string, number>
  changes: Changes
}

export interface Pattern {
  name: string
  signal: string
  conf: number
  bull: boolean | null
}

export interface Scores {
  trend: number
  momentum: number
  volume: number
  pattern: number
  structure: number
  volatility: number
  final: number
}

export interface Targets {
  t1: number
  t2: number
  t3: number
  stopLoss: number
  support: number
  resistance: number
}

export interface Changes {
  d1: number
  d7: number
  d30: number
  d90: number
  d365: number
}

function ema(data: number[], period: number): number[] {
  const k = 2 / (period + 1)
  let val = data.slice(0, period).reduce((a, b) => a + b, 0) / period
  const result: number[] = [val]
  for (let i = period; i < data.length; i++) {
    val = data[i] * k + val * (1 - k)
    result.push(val)
  }
  return result
}

function rsi(prices: number[], period = 14): number {
  const diffs = prices.slice(1).map((p, i) => p - prices[i])
  let avgGain = diffs.slice(0, period).filter(d => d > 0).reduce((a, b) => a + b, 0) / period
  let avgLoss = diffs.slice(0, period).filter(d => d < 0).reduce((a, b) => a + Math.abs(b), 0) / period
  for (let i = period; i < diffs.length; i++) {
    const d = diffs[i]
    avgGain = (avgGain * (period - 1) + Math.max(d, 0)) / period
    avgLoss = (avgLoss * (period - 1) + Math.max(-d, 0)) / period
  }
  const rs = avgGain / (avgLoss || 1e-9)
  return 100 - 100 / (1 + rs)
}

function macd(prices: number[]) {
  const e12 = ema(prices, 12)
  const e26 = ema(prices, 26)
  const offset = e12.length - e26.length
  const macdLine = e26.map((_, i) => e12[i + offset] - e26[i])
  const signalLine = ema(macdLine, 9)
  const off2 = macdLine.length - signalLine.length
  const hist = signalLine.map((_, i) => macdLine[i + off2] - signalLine[i])
  return {
    macd: macdLine[macdLine.length - 1],
    signal: signalLine[signalLine.length - 1],
    hist: hist[hist.length - 1],
  }
}

function bollinger(prices: number[], period = 20) {
  const slice = prices.slice(-period)
  const avg = slice.reduce((a, b) => a + b, 0) / period
  const std = Math.sqrt(slice.reduce((a, b) => a + (b - avg) ** 2, 0) / period)
  return { upper: avg + 2 * std, mid: avg, lower: avg - 2 * std, std }
}

function calcATR(highs: number[], lows: number[], closes: number[], period = 14): number {
  const trs = closes.slice(1).map((_, i) =>
    Math.max(highs[i + 1] - lows[i + 1], Math.abs(highs[i + 1] - closes[i]), Math.abs(lows[i + 1] - closes[i]))
  )
  return trs.slice(-period).reduce((a, b) => a + b, 0) / period
}

function stochastic(highs: number[], lows: number[], closes: number[], k = 14, d = 3) {
  const kVals = closes.map((c, i) => {
    if (i < k - 1) return 50
    const hi = Math.max(...highs.slice(i - k + 1, i + 1))
    const lo = Math.min(...lows.slice(i - k + 1, i + 1))
    return ((c - lo) / (hi - lo + 1e-9)) * 100
  })
  const dVal = kVals.slice(-d).reduce((a, b) => a + b, 0) / d
  return { k: kVals[kVals.length - 1], d: dVal }
}

function detectPatterns(
  closes: number[], highs: number[], lows: number[],
  curr: number, ema20: number, ema50: number, ema200: number,
  ema50prev: number, ema200prev: number
): Pattern[] {
  const patterns: Pattern[] = []
  const n = closes.length

  if (ema50 > ema200 && ema50prev <= ema200prev)
    patterns.push({ name: 'Golden Cross ✨', signal: 'Strong Bullish', conf: 92, bull: true })
  if (ema50 < ema200 && ema50prev >= ema200prev)
    patterns.push({ name: 'Death Cross 💀', signal: 'Strong Bearish', conf: 89, bull: false })

  const rsi14 = rsi(closes, 14)
  if (rsi14 < 30)
    patterns.push({ name: 'RSI Oversold', signal: 'Potential Reversal 🔄', conf: 75, bull: true })
  if (rsi14 > 75)
    patterns.push({ name: 'RSI Overbought ⚡', signal: 'Short-term Caution', conf: 68, bull: false })

  const bb = bollinger(closes)
  if (bb.std < bollinger(closes.slice(0, -10)).std * 0.7)
    patterns.push({ name: 'Bollinger Squeeze 🎯', signal: 'Breakout Imminent', conf: 72, bull: null })

  const hi52 = Math.max(...closes)
  if (curr > hi52 * 0.97)
    patterns.push({ name: '52W High Breakout 🏆', signal: 'Momentum Surge', conf: 84, bull: true })

  const lo60 = n >= 60 ? Math.min(...closes.slice(-60)) : Math.min(...closes)
  if (Math.abs(curr - lo60) / lo60 < 0.03 && closes[n-1] > closes[n-2])
    patterns.push({ name: 'Support Bounce ⬆️', signal: 'Bullish Reversal', conf: 76, bull: true })

  if (curr > ema200 * 1.0 && curr > ema50 && curr > ema20)
    patterns.push({ name: 'Triple EMA Alignment 📈', signal: 'Strong Uptrend', conf: 80, bull: true })

  return patterns.slice(0, 5)
}

export function runAnalysis(
  closes: number[],
  highs: number[],
  lows: number[],
  volumes: number[]
): TAResult {
  const n = closes.length
  const curr = closes[n - 1]
  const prev = closes[n - 2] || curr

  const rsi14 = rsi(closes, 14)
  const rsi7  = rsi(closes, 7)
  const { macd: macdV, signal: macdSig, hist: macdH } = macd(closes)
  const bb     = bollinger(closes)
  const ema20v = ema(closes, 20).at(-1)!
  const ema50v = ema(closes, 50).at(-1)!
  const ema50p = ema(closes, 50).at(-2)!
  const ema200v= ema(closes, Math.min(200, n)).at(-1)!
  const ema200p= ema(closes, Math.min(200, n)).at(-2)!
  const atr    = calcATR(highs, lows, closes)
  const stoch  = stochastic(highs, lows, closes)
  const yearHi = Math.max(...closes)
  const yearLo = Math.min(...closes)
  const avgVol = volumes.slice(-20).reduce((a, b) => a + b, 0) / 20
  const volRatio = volumes[n - 1] / (avgVol || 1)

  // Fibonacci
  const fibRange = yearHi - yearLo
  const fibonacci = Object.fromEntries(
    [['23.6', 0.236], ['38.2', 0.382], ['50.0', 0.500], ['61.8', 0.618], ['78.6', 0.786]]
      .map(([k, v]) => [k, +(yearLo + fibRange * (v as number)).toFixed(2)])
  )

  const patterns = detectPatterns(closes, highs, lows, curr, ema20v, ema50v, ema200v, ema50p, ema200p)

  // ── 6-Layer AI Scoring ──
  let ts = 50
  if (curr > ema20v) ts += 8; if (curr > ema50v) ts += 10; if (curr > ema200v) ts += 15
  if (ema20v > ema50v) ts += 7; if (ema50v > ema200v) ts += 10
  if (curr < ema20v) ts -= 8; if (curr < ema50v) ts -= 12; if (curr < ema200v) ts -= 15
  ts = Math.max(0, Math.min(100, ts))

  let ms = 50
  if (rsi14 > 45 && rsi14 < 65) ms += 20
  if (rsi14 < 30) ms += 10; if (rsi14 > 75) ms -= 20
  if (macdH > 0) ms += 15; if (macdV > macdSig) ms += 10
  if (macdH < 0) ms -= 15; if (stoch.k < 20) ms += 10; if (stoch.k > 80) ms -= 10
  ms = Math.max(0, Math.min(100, ms))

  let vs = 50
  if (volRatio > 2 && curr > prev) vs += 30
  else if (volRatio > 1.5) vs += 15
  else if (volRatio < 0.5) vs -= 10
  vs = Math.max(0, Math.min(100, vs))

  let ps = 50
  patterns.forEach(p => { if (p.bull === true) ps += 15; if (p.bull === false) ps -= 20 })
  ps = Math.max(0, Math.min(100, ps))

  let ss = 50
  if (curr > yearHi * 0.9) ss += 20; if (curr > bb.mid) ss += 10; if (curr < yearLo * 1.1) ss -= 15
  ss = Math.max(0, Math.min(100, ss))

  let vola = 70
  const volatilityPct = (atr / curr) * 100
  if (volatilityPct > 3.5) vola -= 30; else if (volatilityPct > 2) vola -= 15; else if (volatilityPct < 1) vola += 20
  vola = Math.max(0, Math.min(100, vola))

  const final = Math.round(ts * 0.25 + ms * 0.20 + vs * 0.15 + ps * 0.20 + ss * 0.10 + vola * 0.10)

  const chg = (back: number) => n >= back ? +((curr - closes[n - back]) / closes[n - back] * 100).toFixed(2) : 0
  const lo60 = n >= 60 ? Math.min(...closes.slice(-60)) : yearLo
  const hi60 = n >= 60 ? Math.max(...highs.slice(-60)) : yearHi

  return {
    rsi14: +rsi14.toFixed(2), rsi7: +rsi7.toFixed(2),
    macd: +macdV.toFixed(3), macdSignal: +macdSig.toFixed(3), macdHist: +macdH.toFixed(3),
    ema20: +ema20v.toFixed(2), ema50: +ema50v.toFixed(2), ema200: +ema200v.toFixed(2),
    bbUpper: +bb.upper.toFixed(2), bbMid: +bb.mid.toFixed(2), bbLower: +bb.lower.toFixed(2), bbStd: +bb.std.toFixed(2),
    atr14: +atr.toFixed(2), stochK: +stoch.k.toFixed(2), stochD: +stoch.d.toFixed(2),
    yearHigh: +yearHi.toFixed(2), yearLow: +yearLo.toFixed(2), volRatio: +volRatio.toFixed(2),
    patterns, fibonacci,
    scores: { trend: ts, momentum: ms, volume: vs, pattern: ps, structure: ss, volatility: vola, final },
    targets: {
      t1: +(curr * (1 + atr / curr * 3)).toFixed(2),
      t2: +(curr * (1 + atr / curr * 6)).toFixed(2),
      t3: +(curr * (1 + atr / curr * 10)).toFixed(2),
      stopLoss: +(curr * (1 - atr / curr * 2)).toFixed(2),
      support: +Math.max(lo60, fibonacci['38.2']).toFixed(2),
      resistance: +Math.min(hi60 * 1.01, yearHi).toFixed(2),
    },
    changes: { d1: chg(1), d7: chg(7), d30: chg(22), d90: chg(66), d365: chg(252) },
  }
}

export function getVerdict(score: number) {
  if (score >= 80) return { label: 'STRONG BUY', icon: '🚀', color: '#10b981', cls: 'strong-buy' }
  if (score >= 65) return { label: 'BUY',         icon: '📈', color: '#34d399', cls: 'buy' }
  if (score >= 48) return { label: 'HOLD',        icon: '⚖️', color: '#f59e0b', cls: 'hold' }
  if (score >= 30) return { label: 'SELL',        icon: '⚠️', color: '#f97316', cls: 'sell' }
  return               { label: 'STRONG SELL',    icon: '🔴', color: '#ef4444', cls: 'strong-sell' }
}
