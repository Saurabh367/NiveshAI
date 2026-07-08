'use client'
import { useState, useEffect } from 'react'
import useSWR from 'swr'
import Link from 'next/link'
import { motion } from 'framer-motion'

const fetcher = (url: string) => fetch(url).then(r => r.json())

export default function Watchlist() {
  const [symbols, setSymbols] = useState<string[]>([])
  const [newSym, setNewSym] = useState('')

  useEffect(() => {
    const saved = localStorage.getItem('niveshai_watchlist')
    if (saved) setSymbols(JSON.parse(saved))
    else setSymbols(['RELIANCE', 'TCS', 'HDFCBANK'])
  }, [])

  const save = (syms: string[]) => {
    setSymbols(syms)
    localStorage.setItem('niveshai_watchlist', JSON.stringify(syms))
  }

  const add = (e: React.FormEvent) => {
    e.preventDefault()
    const s = newSym.trim().toUpperCase()
    if (s && !symbols.includes(s)) save([...symbols, s])
    setNewSym('')
  }

  const remove = (s: string) => save(symbols.filter(x => x !== s))

  // In a real app we'd fetch all at once. For demo we'll fetch individually or use the universe mock
  const { data: n50Data } = useSWR('/api/universe', fetcher)
  const universe = n50Data?.data || []

  return (
    <div className="p-6 md:p-10 max-w-7xl mx-auto">
      <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} className="mb-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold">My Watchlist</h1>
          <p className="text-tx2">Track your favorite NSE stocks</p>
        </div>
        
        <form onSubmit={add} className="flex w-full md:w-auto relative">
          <input
            type="text"
            value={newSym}
            onChange={(e) => setNewSym(e.target.value)}
            placeholder="Add symbol (e.g. ITC)"
            className="px-4 py-2 bg-white/5 border border-white/10 rounded-l-lg focus:outline-none focus:border-orange-500 w-full md:w-48 uppercase"
          />
          <button type="submit" className="btn-primary rounded-l-none rounded-r-lg">Add</button>
        </form>
      </motion.div>

      {symbols.length === 0 ? (
        <div className="glass p-10 text-center text-tx3">
          <div className="text-4xl mb-2">👁️</div>
          <h3 className="text-lg font-bold">Watchlist is empty</h3>
          <p>Add some NSE symbols above to start tracking them.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {symbols.map((sym: string, i: number) => {
            const match = universe.find((u: any) => u.nseSymbol === sym)
            const price = match?.nsePrice || 0
            const chg = match?.nseChange || 0
            return (
              <motion.div 
                key={sym}
                initial={{opacity:0, scale:0.95}}
                animate={{opacity:1, scale:1}}
                transition={{delay: i*0.05}}
                className="glass p-5 group relative"
              >
                <button 
                  onClick={() => remove(sym)}
                  className="absolute top-4 right-4 w-6 h-6 rounded-full bg-red/20 text-red flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  ×
                </button>
                <div className="font-bold text-xl mb-1">{sym}</div>
                <div className="text-xs text-tx3 mb-4">{match?.name || 'Loading data...'}</div>
                
                <div className="flex justify-between items-end mb-4">
                  <div>
                    <div className="text-2xl font-black">₹{price ? price.toLocaleString('en-IN') : '—'}</div>
                    <div className={`text-sm font-bold ${chg >= 0 ? 'text-green' : 'text-red'}`}>
                      {chg >= 0 ? '+' : ''}{chg ? chg.toFixed(2) : '—'}%
                    </div>
                  </div>
                </div>

                <Link href={`/predictor?sym=${sym}`}>
                  <button className="w-full py-2 rounded bg-white/5 hover:bg-orange-500/20 hover:text-orange-400 transition-colors text-sm font-bold">
                    🔮 Full AI Analysis
                  </button>
                </Link>
              </motion.div>
            )
          })}
        </div>
      )}
    </div>
  )
}
