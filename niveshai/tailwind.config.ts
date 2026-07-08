import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        bg1: '#000010',
        bg2: '#0b0f19',
        bg3: '#1a1f2e',
        tx1: '#f8fafc',
        tx2: '#94a3b8',
        tx3: '#475569',
        green: '#10b981',
        red: '#ef4444',
        orange: '#f59e0b',
        saffron: '#ff9933',
        emerald: '#138808',
      },
      animation: {
        'marquee': 'marquee 25s linear infinite',
        'pulse-slow': 'pulse 4s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
      keyframes: {
        marquee: {
          '0%': { transform: 'translateX(0%)' },
          '100%': { transform: 'translateX(-100%)' },
        }
      }
    },
  },
  plugins: [],
}
export default config
