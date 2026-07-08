import type { Metadata } from 'next'
import './globals.css'
import Sidebar from '@/components/Sidebar'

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
        <main className="flex-1 overflow-y-auto relative bg-bg1">
          {children}
        </main>
      </body>
    </html>
  )
}
