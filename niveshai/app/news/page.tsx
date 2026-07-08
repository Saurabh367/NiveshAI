'use client'
import { useState } from 'react'
import useSWR from 'swr'
import { motion } from 'framer-motion'

const fetcher = (url: string) => fetch(url).then(r => r.json())

export default function NewsFeed() {
  const { data: newsData, isLoading } = useSWR('/api/news', fetcher)
  const [filter, setFilter] = useState('all')
  
  const news = newsData?.data || []
  const filtered = filter === 'all' ? news : news.filter((n: any) => n.sentiment === filter)

  return (
    <div className="p-6 md:p-10 max-w-5xl mx-auto">
      <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} className="mb-8">
        <h1 className="text-3xl font-bold">Market News</h1>
        <p className="text-tx2">Live RSS Feeds with AI Sentiment Analysis</p>
      </motion.div>

      <div className="flex gap-2 mb-8">
        {['all', 'bullish', 'bearish', 'neutral'].map(f => (
          <button 
            key={f}
            onClick={() => setFilter(f)}
            className={`px-4 py-2 rounded-full text-sm font-bold capitalize transition-colors ${
              filter === f 
                ? f==='bullish'?'bg-green text-black':f==='bearish'?'bg-red text-white':'bg-white text-black' 
                : 'glass hover:bg-white/10'
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="text-center py-20 text-tx3">Fetching live news...</div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-20 text-tx3">No news found for this filter.</div>
      ) : (
        <div className="space-y-4">
          {filtered.map((item: any, i: number) => (
            <motion.div 
              key={i}
              initial={{opacity:0, y:20}}
              animate={{opacity:1, y:0}}
              transition={{delay: i*0.05}}
              className="glass p-6 hover:border-white/20 transition-colors"
            >
              <div className="flex justify-between items-start mb-2">
                <span className="text-xs font-bold text-orange-400 uppercase tracking-wider">{item.source}</span>
                <span className={`text-xs px-2 py-1 rounded font-bold ${
                  item.sentiment==='bullish' ? 'bg-green/10 text-green' :
                  item.sentiment==='bearish' ? 'bg-red/10 text-red' : 'bg-white/10 text-tx2'
                }`}>
                  {item.sentiment}
                </span>
              </div>
              <a href={item.link} target="_blank" rel="noreferrer" className="block mt-2 mb-3">
                <h2 className="text-xl font-bold hover:text-orange-400 transition-colors">{item.title}</h2>
              </a>
              <p className="text-tx2 text-sm leading-relaxed mb-4">{item.summary}</p>
              <div className="text-xs text-tx3">
                {new Date(item.pubDate).toLocaleString('en-IN', {
                  timeZone: 'Asia/Kolkata',
                  dateStyle: 'medium',
                  timeStyle: 'short'
                })}
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  )
}
