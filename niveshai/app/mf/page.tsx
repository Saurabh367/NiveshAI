'use client'
import { useState } from 'react'
import useSWR from 'swr'
import { motion } from 'framer-motion'

const fetcher = (url: string) => fetch(url).then(r => r.json())

export default function MutualFunds() {
  const [query, setQuery] = useState('')
  const { data: mfData, isLoading } = useSWR(`/api/mf?q=${encodeURIComponent(query)}`, fetcher)
  
  const funds = mfData?.data || []

  return (
    <div className="p-6 md:p-10 max-w-7xl mx-auto">
      <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} className="mb-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold">Mutual Funds</h1>
          <p className="text-tx2">Live NAVs from AMFI India</p>
        </div>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search funds (e.g. Parag Parikh)"
          className="px-4 py-2 bg-white/5 border border-white/10 rounded-lg focus:outline-none focus:border-orange-500 w-full md:w-64"
        />
      </motion.div>

      {isLoading ? (
        <div className="text-center py-20 text-tx3">Fetching live NAVs from AMFI...</div>
      ) : funds.length === 0 ? (
        <div className="glass p-10 text-center text-tx3">
          <div className="text-4xl mb-2">🏦</div>
          <h3 className="text-lg font-bold">No funds found</h3>
          <p>Try searching for a different AMC or scheme.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {funds.map((f: any, i: number) => (
            <motion.div 
              key={f.code}
              initial={{opacity:0, scale:0.95}}
              animate={{opacity:1, scale:1}}
              transition={{delay: Math.min(i*0.02, 0.5)}} // Cap delay
              className="glass p-5 hover:border-orange-500/30 transition-colors"
            >
              <div className="text-xs text-orange-400 font-bold mb-2 line-clamp-1">{f.category}</div>
              <div className="font-bold text-lg mb-4 line-clamp-2 leading-tight h-10">{f.name}</div>
              
              <div className="flex justify-between items-end">
                <div>
                  <div className="text-xs text-tx3 mb-1">Latest NAV</div>
                  <div className="text-2xl font-black text-green">₹{f.nav?.toFixed(4)}</div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-tx3 mb-1">Code</div>
                  <div className="font-mono text-sm">{f.code}</div>
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-white/5 text-xs text-tx3 text-center">
                As on {f.date}
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  )
}
