'use client'
import { useState, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import useSWR from 'swr'
import { motion } from 'framer-motion'
import dynamic from 'next/dynamic'

// Dynamically import lightweight-charts component to avoid SSR issues
const TradingChart = dynamic(() => import('@/components/Charts/TradingChart'), { ssr: false })

const fetcher = (url: string) => fetch(url).then(r => r.json())

function PredictorContent() {
  const searchParams = useSearchParams()
  const initSym = searchParams.get('sym') || 'RELIANCE'
  
  const [symInput, setSymInput] = useState(initSym)
  const [activeSym, setActiveSym] = useState(initSym)

  // Fetch AI Analysis
  const { data: analysisData, error: analysisError, isLoading: loadingAnalysis } = useSWR(
    activeSym ? `/api/analyse/${activeSym}` : null, 
    fetcher
  )
  
  // Fetch Historical OHLC for Chart
  const { data: chartData } = useSWR(
    activeSym ? `/api/history/${activeSym}` : null,
    fetcher
  )

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    if (symInput) setActiveSym(symInput.toUpperCase())
  }

  const analysis = analysisData?.data
  const error = analysisError || (analysisData && !analysisData.ok ? analysisData.error : null)

  return (
    <>
      <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} className="mb-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold">AI Predictor</h1>
          <p className="text-tx2">Deep Technical & Momentum Analysis</p>
        </div>
        
        <form onSubmit={handleSearch} className="flex w-full md:w-auto relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-tx3">🔍</span>
          <input
            type="text"
            value={symInput}
            onChange={(e) => setSymInput(e.target.value)}
            placeholder="NSE Symbol (e.g. INFY)"
            className="pl-9 pr-4 py-2 bg-white/5 border border-white/10 rounded-l-lg focus:outline-none focus:border-orange-500 w-full md:w-64 uppercase"
          />
          <button type="submit" className="btn-primary rounded-l-none rounded-r-lg">Analyze</button>
        </form>
      </motion.div>

      {loadingAnalysis && (
        <div className="flex flex-col items-center justify-center h-64 space-y-4">
          <div className="w-12 h-12 border-4 border-orange-500 border-t-transparent rounded-full animate-spin"></div>
          <div className="text-tx2">Running multi-layer AI models...</div>
        </div>
      )}

      {error && (
        <div className="glass p-8 text-center text-red">
          <div className="text-4xl mb-4">❌</div>
          <h2 className="text-xl font-bold mb-2">Analysis Failed</h2>
          <p>{error}</p>
        </div>
      )}

      {analysis && !loadingAnalysis && (
        <motion.div initial={{opacity:0,y:20}} animate={{opacity:1,y:0}} className="space-y-6">
          
          {/* Hero Row */}
          <div className="glass p-6 md:p-8 flex flex-col md:flex-row justify-between items-center gap-6 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-64 h-64 bg-orange-500/10 rounded-full blur-3xl pointer-events-none -mr-32 -mt-32"></div>
            
            <div className="flex-1">
              <div className="flex items-center gap-3 mb-2">
                <h2 className="text-4xl font-black">{analysis.nse_symbol}</h2>
                <span className="px-2 py-1 bg-white/10 rounded text-xs font-bold">{analysis.sector || 'NSE'}</span>
              </div>
              <div className="text-tx2">{analysis.name}</div>
              
              <div className="mt-6 flex items-end gap-4">
                <div className="text-5xl font-black">₹{analysis.price?.toLocaleString('en-IN', {minimumFractionDigits:2})}</div>
                <div className={`text-xl font-bold mb-1 ${analysis.change_1d >= 0 ? 'text-green' : 'text-red'}`}>
                  {analysis.change_1d >= 0 ? '▲' : '▼'} {Math.abs(analysis.change_1d).toFixed(2)}%
                </div>
              </div>
            </div>

            <div className={`flex flex-col items-center justify-center p-6 rounded-2xl border ${
              analysis.scores.final >= 70 ? 'bg-green/10 border-green/20 text-green' :
              analysis.scores.final >= 50 ? 'bg-orange-500/10 border-orange-500/20 text-orange-400' :
              'bg-red/10 border-red/20 text-red'
            }`}>
              <div className="text-6xl mb-2">{analysis.verdict_icon}</div>
              <div className="text-sm font-bold uppercase tracking-widest opacity-80">AI Verdict</div>
              <div className="text-2xl font-black">{analysis.verdict}</div>
              <div className="mt-2 text-4xl font-black opacity-90">{analysis.scores.final}<span className="text-xl opacity-50">/100</span></div>
            </div>
          </div>

          {/* Chart Row */}
          <div className="glass p-6">
            <h3 className="text-xl font-bold mb-4">TradingView Chart (Daily)</h3>
            {chartData?.data ? (
              <TradingChart data={chartData.data} />
            ) : (
              <div className="h-[400px] flex items-center justify-center text-tx3">Loading chart data...</div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Targets */}
            <div className="glass p-6">
              <h3 className="text-xl font-bold mb-6">🎯 Price Targets</h3>
              <div className="space-y-4">
                <div className="flex justify-between items-center p-3 rounded-lg bg-green/5 border border-green/10">
                  <span className="text-tx2">Target 1 (1-2 months)</span>
                  <span className="text-xl font-bold text-green">₹{analysis.targets.t1.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between items-center p-3 rounded-lg bg-green/5 border border-green/10">
                  <span className="text-tx2">Target 2 (3-6 months)</span>
                  <span className="text-xl font-bold text-green">₹{analysis.targets.t2.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between items-center p-3 rounded-lg bg-green/5 border border-green/10">
                  <span className="text-tx2">Target 3 (6-12 months)</span>
                  <span className="text-xl font-bold text-green">₹{analysis.targets.t3.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between items-center p-3 rounded-lg bg-red/5 border border-red/10 mt-6">
                  <span className="text-tx2">Strict Stop Loss</span>
                  <span className="text-xl font-bold text-red">₹{analysis.targets.stopLoss.toLocaleString('en-IN')}</span>
                </div>
              </div>
            </div>

            {/* Technicals */}
            <div className="glass p-6">
              <h3 className="text-xl font-bold mb-6">📐 Key Technicals</h3>
              <div className="grid grid-cols-2 gap-4">
                <div className="p-3 rounded-lg bg-white/5">
                  <div className="text-tx3 text-xs mb-1">RSI (14)</div>
                  <div className={`text-lg font-bold ${analysis.rsi14 > 70 ? 'text-red' : analysis.rsi14 < 30 ? 'text-green' : 'text-tx1'}`}>
                    {analysis.rsi14} {analysis.rsi14 > 70 ? '(Overbought)' : analysis.rsi14 < 30 ? '(Oversold)' : ''}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-white/5">
                  <div className="text-tx3 text-xs mb-1">MACD Hist</div>
                  <div className={`text-lg font-bold ${analysis.macdHist > 0 ? 'text-green' : 'text-red'}`}>
                    {analysis.macdHist > 0 ? '+' : ''}{analysis.macdHist}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-white/5">
                  <div className="text-tx3 text-xs mb-1">200 EMA</div>
                  <div className="text-lg font-bold">₹{analysis.ema200.toLocaleString('en-IN')}</div>
                </div>
                <div className="p-3 rounded-lg bg-white/5">
                  <div className="text-tx3 text-xs mb-1">Vol Ratio</div>
                  <div className={`text-lg font-bold ${analysis.volRatio > 1.5 ? 'text-green' : 'text-tx1'}`}>
                    {analysis.volRatio}x avg
                  </div>
                </div>
              </div>
              
              <div className="mt-6">
                <h4 className="text-sm font-bold text-tx2 mb-3">Detected Patterns</h4>
                <div className="space-y-2">
                  {analysis.patterns?.map((p: any, i: number) => (
                    <div key={i} className={`flex justify-between items-center p-2 rounded text-sm ${p.bull===true?'bg-green/10 text-green':p.bull===false?'bg-red/10 text-red':'bg-orange-500/10 text-orange-400'}`}>
                      <span>{p.name}</span>
                      <span className="font-bold text-xs">{p.signal}</span>
                    </div>
                  ))}
                  {!analysis.patterns?.length && <div className="text-sm text-tx3">No major patterns detected currently.</div>}
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </>
  )
}

export default function Predictor() {
  return (
    <div className="p-6 md:p-10 max-w-6xl mx-auto pb-20">
      <Suspense fallback={<div className="text-center text-tx3 py-20">Loading AI Predictor...</div>}>
        <PredictorContent />
      </Suspense>
    </div>
  )
}
