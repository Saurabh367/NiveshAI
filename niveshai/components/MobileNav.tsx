'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

export default function MobileNav() {
  const pathname = usePathname()

  const links = [
    { name: 'Home', href: '/', icon: '📊' },
    { name: 'Scanner', href: '/scanner', icon: '🔍' },
    { name: 'Watchlist', href: '/watchlist', icon: '👁️' },
    { name: 'IPO', href: '/ipo', icon: '🚀' },
    { name: 'News', href: '/news', icon: '📰' },
  ]

  return (
    <div className="md:hidden fixed bottom-0 left-0 right-0 glass border-t border-white/10 z-50 px-2 pb-safe">
      <nav className="flex justify-around items-center h-16">
        {links.map((link) => {
          const isActive = pathname === link.href
          return (
            <Link
              key={link.name}
              href={link.href}
              className={`flex flex-col items-center justify-center w-full h-full space-y-1 transition-all ${
                isActive ? 'text-orange-400' : 'text-tx2 hover:text-tx1'
              }`}
            >
              <span className="text-xl">{link.icon}</span>
              <span className="text-[10px] font-semibold">{link.name}</span>
            </Link>
          )
        })}
      </nav>
    </div>
  )
}
