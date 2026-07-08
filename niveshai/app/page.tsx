'use client'
import useSWR from 'swr'
import { motion } from 'framer-motion'
import Link from 'next/link'

const fetcher = (url: string) => fetch(url).then(r => r.json())

export default function Dashboard() {
  const { data: indicesData } = useSWR('/api/indices', fetcher, { refreshInterval: 15000 })
  const { data: n50Data } = useSWR('/api/universe', fetcher, { refreshInterval: 60000 })
  
  const indices = indicesData?.data || []
  const universe = n50Data?.data || []

  // Mock some analyses for the dashboard feed until full scanner is implemented
  const mockAnalyses = universe.slice(0, 8).map((u: any) => ({
    ...u,
    score: Math.floor(Math.random() * 40) + 50,
    verdict: Math.random() > 0.5 ? 'BUY' : 'HOLD',
  })).sort((a: any, b: any) => b.score - a.score)

  return (
    <div className="p-6 md:p-10 max-w-7xl mx-auto">
      <motion.div initial={{opacity:0,y:20}} animate={{opacity:1,y:0}} className="mb-10">
        <h1 className="text-3xl font-bold mb-2">Market Overview</h1>
        <p className="text-tx2">Live updates from NSE & BSE</p>
      </motion.div>

      {/* Indices Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        {indices.length ? indices.map((idx: any, i: number) => {
          const up = idx.pChange >= 0
          return (
            <motion.div 
              key={idx.symbol}
              initial={{opacity:0, scale:0.95}}
              animate={{opacity:1, scale:1}}
              transition={{delay: i*0.1}}
              className={`glass p-5 ${Math.abs(idx.pChange)>1?(up?'glow-green':'glow-red'):''}`}
            >
              <div className="text-tx2 text-sm font-semibold mb-1">{idx.name}</div>
              <div className="text-2xl font-black">{idx.price?.toLocaleString('en-IN', {maximumFractionDigits:0})}</div>
              <div className={`text-sm font-bold ${up?'text-green':'text-red'}`}>
                {up?'+':''}{idx.pChange?.toFixed(2)}%
              </div>
            </motion.div>
          )
        }) : Array(4).fill(0).map((_,i) => <div key={i} className="glass p-5 h-24 animate-pulse-slow"></div>)}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* NIFTY 50 Constituents Quick View */}
        <div className="lg:col-span-2 glass p-6">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-xl font-bold">NIFTY 50 Watch</h2>
            <Link href="/scanner" className="text-xs text-orange-400 hover:underline">View All 500 →</Link>
          </div>
          
          <div className="space-y-3">
            {universe.length ? universe.slice(0, 10).map((u: any, i: number) => {
              const up = u.nseChange >= 0
              return (
                <Link href={`/predictor?sym=${u.nseSymbol}`} key={u.nseSymbol}>
                  <div className="flex justify-between items-center p-3 rounded-lg hover:bg-white/5 transition-colors cursor-pointer group">
                    <div>
                      <div className="font-bold text-tx1 group-hover:text-orange-400 transition-colors">{u.nseSymbol}</div>
                      <div className="text-xs text-tx3">{u.name}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-semibold">₹{u.nsePrice?.toLocaleString('en-IN')}</div>
                      <div className={`text-xs font-bold ${up?'text-green':'text-red'}`}>
                        {up?'+':''}{u.nseChange?.toFixed(2)}%
                      </div>
                    </div>
                  </div>
                </Link>
              )
            }) : <div className="h-64 flex items-center justify-center text-tx3">Loading Universe...</div>}
          </div>
        </div>

        {/* AI Signals Feed */}
        <div className="glass p-6">
          <h2 className="text-xl font-bold mb-6 flex items-center gap-2">
            <span>⚡</span> AI Signals
          </h2>
          <div className="space-y-4">
            {mockAnalyses.length ? mockAnalyses.map((m: any) => (
              <Link href={`/predictor?sym=${m.nseSymbol}`} key={m.nseSymbol}>
                <div className="p-4 rounded-xl bg-white/[0.02] border border-white/[0.05] hover:border-orange-500/30 transition-all cursor-pointer">
                  <div className="flex justify-between items-start mb-2">
                    <span className="font-bold">{m.nseSymbol}</span>
                    <span className={`text-xs px-2 py-1 rounded-full font-bold ${m.verdict==='BUY'?'bg-green/10 text-green':'bg-orange-500/10 text-orange-400'}`}>
                      {m.verdict}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-tx2">
                    <span>AI Score:</span>
                    <span className={`font-bold ${m.score>=70?'text-green':'text-orange-400'}`}>{m.score}/100</span>
                  </div>
                </div>
              </Link>
            )) : <div className="text-tx3 text-center py-10">Waiting for AI engine...</div>}
          </div>
        </div>
      </div>
    </div>
  )
}
