import type { Metadata } from 'next'
import './globals.css'
import Sidebar from '@/components/Sidebar'
import MobileNav from '@/components/MobileNav'

export const metadata: Metadata = {
  title: 'NiveshAI | AI Stock Predictor',
  description: 'AI-powered stock analysis for Indian markets (NSE & BSE)',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body className="flex h-screen overflow-hidden">
        <Sidebar />
        <main className="flex-1 overflow-y-auto relative bg-bg1 pb-20 md:pb-0">
          {children}
        </main>
        <MobileNav />
      </body>
    </html>
  )
}
