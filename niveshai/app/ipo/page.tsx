'use client'
import { useState } from 'react'
import useSWR from 'swr'
import { motion } from 'framer-motion'

const fetcher = (url: string) => fetch(url).then(r => r.json())

export default function IPOTracker() {
  const { data: ipoData, isLoading } = useSWR('/api/ipos', fetcher)
  const [tab, setTab] = useState('current-open')
  
  const ipos = ipoData?.data || []
  const filtered = ipos.filter((i: any) => i._status === tab)

  return (
    <div className="p-6 md:p-10 max-w-7xl mx-auto">
      <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} className="mb-8">
        <h1 className="text-3xl font-bold">IPO Tracker</h1>
        <p className="text-tx2">Live Mainboard & SME IPOs from NSE India</p>
      </motion.div>

      <div className="flex gap-2 mb-8 overflow-x-auto pb-2 scrollbar-hide">
        {[
          { id: 'current-open', label: 'Open Now' },
          { id: 'upcoming', label: 'Upcoming' },
          { id: 'basis-of-allotment', label: 'Allotment' },
          { id: 'listed', label: 'Recently Listed' }
        ].map(t => (
          <button 
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 rounded-full whitespace-nowrap text-sm font-bold transition-colors ${
              tab === t.id ? 'bg-orange-500 text-white' : 'glass hover:bg-white/10'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="text-center py-20 text-tx3">Fetching from NSE...</div>
      ) : filtered.length === 0 ? (
        <div className="glass p-10 text-center text-tx3">
          <div className="text-4xl mb-2">🎟️</div>
          <h3 className="text-lg font-bold">No IPOs found</h3>
          <p>There are no IPOs in this category right now.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((ipo: any, i: number) => {
            const name = ipo.companyName || ipo.company_name || ipo.name || 'Unknown Company'
            return (
              <motion.div 
                key={i}
                initial={{opacity:0, scale:0.95}}
                animate={{opacity:1, scale:1}}
                transition={{delay: i*0.05}}
                className="glass p-6"
              >
                <div className="font-bold text-lg mb-1">{name}</div>
                <div className="text-xs text-orange-400 font-bold mb-4 uppercase">{ipo._status}</div>
                
                <div className="space-y-3 text-sm">
                  <div className="flex justify-between border-b border-white/5 pb-2">
                    <span className="text-tx3">Open Date</span>
                    <span className="font-semibold">{ipo.bidOpenDate || ipo.openDate || '-'}</span>
                  </div>
                  <div className="flex justify-between border-b border-white/5 pb-2">
                    <span className="text-tx3">Close Date</span>
                    <span className="font-semibold">{ipo.bidCloseDate || ipo.closeDate || '-'}</span>
                  </div>
                  <div className="flex justify-between border-b border-white/5 pb-2">
                    <span className="text-tx3">Price Band</span>
                    <span className="font-semibold">{ipo.issuePrice || ipo.priceBand || '-'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-tx3">Issue Size</span>
                    <span className="font-semibold">{ipo.issueSize || ipo.issue_size || '-'}</span>
                  </div>
                </div>
              </motion.div>
            )
          })}
        </div>
      )}
    </div>
  )
}
