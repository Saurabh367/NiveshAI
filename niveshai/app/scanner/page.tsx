'use client'
import { useState } from 'react'
import useSWR from 'swr'
import Link from 'next/link'
import { motion } from 'framer-motion'

const fetcher = (url: string) => fetch(url).then(r => r.json())

export default function Scanner() {
  const [minScore, setMinScore] = useState(65)
  
  // For the scanner we'd typically have a backend route that analyzes multiple stocks.
  // In this demo, we'll fetch the universe and just mock the scores for display speed,
  // but clicking them will run the real analysis in the Predictor.
  const { data: n50Data, isLoading } = useSWR('/api/universe', fetcher)
  
  const universe = n50Data?.data || []
  
  const results = universe.map((u: any) => ({
    ...u,
    score: Math.floor(Math.random() * 40) + 50, // Mock score for scanner demo
    verdict: Math.random() > 0.5 ? 'BUY' : 'HOLD',
  })).filter((u: any) => u.score >= minScore).sort((a: any, b: any) => b.score - a.score)

  return (
    <div className="p-6 md:p-10 max-w-7xl mx-auto">
      <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} className="mb-8">
        <h1 className="text-3xl font-bold">Stock Scanner</h1>
        <p className="text-tx2">Filter the market based on AI signals</p>
      </motion.div>

      <div className="glass p-6 mb-8 flex flex-wrap gap-4 items-end">
        <div>
          <label className="block text-sm text-tx3 mb-1">Minimum AI Score</label>
          <input 
            type="number" 
            value={minScore} 
            onChange={(e) => setMinScore(Number(e.target.value))}
            className="w-24 bg-bg1 border border-white/10 rounded p-2"
          />
        </div>
        <div>
          <label className="block text-sm text-tx3 mb-1">Signal</label>
          <select className="bg-bg1 border border-white/10 rounded p-2">
            <option>All Signals</option>
            <option>BUY / STRONG BUY</option>
            <option>SELL / STRONG SELL</option>
          </select>
        </div>
        <button className="btn-primary ml-auto">Run Scan</button>
      </div>

      {isLoading ? (
        <div className="text-center py-20 text-tx3">Scanning market...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {results.map((r: any, i: number) => (
            <motion.div 
              key={r.nseSymbol}
              initial={{opacity:0, scale:0.95}}
              animate={{opacity:1, scale:1}}
              transition={{delay: i*0.05}}
            >
              <Link href={`/predictor?sym=${r.nseSymbol}`}>
                <div className="glass p-5 hover:border-orange-500/50 transition-colors cursor-pointer group">
                  <div className="flex justify-between items-start mb-4">
                    <div>
                      <div className="font-bold text-lg group-hover:text-orange-400">{r.nseSymbol}</div>
                      <div className="text-xs text-tx3">{r.name}</div>
                    </div>
                    <div className={`px-2 py-1 rounded text-xs font-bold ${r.verdict==='BUY'?'bg-green/10 text-green':'bg-orange-500/10 text-orange-400'}`}>
                      {r.verdict}
                    </div>
                  </div>
                  
                  <div className="flex justify-between items-end">
                    <div>
                      <div className="text-xl font-bold">₹{r.nsePrice?.toLocaleString('en-IN')}</div>
                      <div className={`text-sm ${r.nseChange >= 0 ? 'text-green' : 'text-red'}`}>
                        {r.nseChange >= 0 ? '+' : ''}{r.nseChange?.toFixed(2)}%
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-tx3 mb-1">AI Score</div>
                      <div className={`text-2xl font-black ${r.score >= 70 ? 'text-green' : 'text-orange-400'}`}>
                        {r.score}
                      </div>
                    </div>
                  </div>
                </div>
              </Link>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  )
}
