'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

export default function Sidebar() {
  const pathname = usePathname()

  const links = [
    { name: 'Dashboard', href: '/', icon: '📊' },
    { name: 'AI Predictor', href: '/predictor', icon: '🔮' },
    { name: 'Stock Scanner', href: '/scanner', icon: '🔍' },
    { name: 'Watchlist', href: '/watchlist', icon: '👁️' },
    { name: 'IPO Tracker', href: '/ipo', icon: '🚀' },
    { name: 'Mutual Funds', href: '/mf', icon: '🏦' },
    { name: 'News Feed', href: '/news', icon: '📰' },
  ]

  return (
    <div className="w-64 border-r border-white/5 bg-bg1/80 backdrop-blur-xl h-screen flex flex-col hidden md:flex shrink-0 z-50 relative">
      <div className="p-6 border-b border-white/5">
        <h1 className="text-2xl font-black bg-gradient-to-r from-orange-400 to-saffron text-transparent bg-clip-text">
          🇮🇳 NiveshAI
        </h1>
        <div className="text-[10px] text-emerald-400 font-medium mt-1">Live from NSE & BSE</div>
      </div>

      <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
        {links.map((link) => {
          const isActive = pathname === link.href
          return (
            <Link
              key={link.name}
              href={link.href}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${
                isActive
                  ? 'bg-gradient-to-r from-orange-500/10 to-transparent border border-orange-500/20 text-orange-400'
                  : 'text-tx2 hover:bg-white/5 hover:text-tx1'
              }`}
            >
              <span className="text-xl">{link.icon}</span>
              <span className="font-semibold text-sm">{link.name}</span>
            </Link>
          )
        })}
      </nav>

      <div className="p-4 border-t border-white/5 text-xs text-tx3 text-center">
        Powered by AI • Vercel Edge
      </div>
    </div>
  )
}
