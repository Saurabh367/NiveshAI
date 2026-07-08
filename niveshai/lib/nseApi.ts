// NSE India API client — all data fetched dynamically
const NSE_BASE = 'https://www.nseindia.com'
const NSE_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  'Accept': '*/*',
  'Accept-Language': 'en-US,en;q=0.9',
  'Referer': 'https://www.nseindia.com/',
}

async function nseGet(path: string) {
  try {
    // First hit homepage for cookies
    const home = await fetch(`${NSE_BASE}/`, { headers: NSE_HEADERS, cache: 'no-store' })
    const cookies = home.headers.get('set-cookie') || ''
    const r = await fetch(`${NSE_BASE}${path}`, {
      headers: { ...NSE_HEADERS, Cookie: cookies },
      cache: 'no-store',
    })
    if (!r.ok) return null
    return r.json()
  } catch { return null }
}

export async function fetchIndexConstituents(index: string) {
  const data = await nseGet(`/api/equity-stockIndices?index=${encodeURIComponent(index)}`)
  if (!data?.data) return []
  return data.data
    .filter((s: Record<string, unknown>) => s.priority === 0 || s.series === 'EQ')
    .map((s: Record<string, unknown>) => ({
      nseSymbol: s.symbol as string,
      yfSymbol: `${s.symbol}.NS`,
      name: (s.meta as Record<string, string>)?.companyName || s.symbol,
      sector: (s.meta as Record<string, string>)?.industry || '',
      isin: (s.meta as Record<string, string>)?.isin || '',
      nsePrice: s.lastPrice,
      nseChange: s.pChange,
    }))
}

export async function fetchNSEIndexQuote(index: string) {
  const data = await nseGet(`/api/equity-stockIndices?index=${encodeURIComponent(index)}`)
  return data?.metadata || null
}

export async function fetchNSEIPOs() {
  const statuses = ['ipo-current-open', 'ipo-upcoming', 'ipo-basis-of-allotment', 'ipo-listed-performance-data']
  const all: unknown[] = []
  for (const s of statuses) {
    const data = await nseGet(`/api/${s}`)
    const items = Array.isArray(data) ? data : data?.data || data?.ipoData || []
    items.forEach((item: unknown) => {
      (item as Record<string, string>)._status = s.replace('ipo-', '').replace('-data', '').replace('-performance', '')
      all.push(item)
    })
  }
  return all
}

export async function fetchAMFINavs(query = '') {
  try {
    const r = await fetch('https://www.amfiindia.com/spages/NAVAll.txt', { cache: 'no-store' })
    const text = await r.text()
    const navs: Record<string, unknown>[] = []
    let category = ''
    for (const line of text.split('\n')) {
      if (!line.trim()) continue
      if (!line.includes(';')) { category = line.trim(); continue }
      const parts = line.split(';')
      if (parts.length < 5) continue
      const navVal = parseFloat(parts[4]?.trim())
      if (!isNaN(navVal) && navVal > 0) {
        const name = parts[3]?.trim() || ''
        if (!query || name.toLowerCase().includes(query.toLowerCase())) {
          navs.push({ code: parts[0]?.trim(), name, nav: navVal, date: parts[5]?.trim(), category })
        }
      }
    }
    return navs
  } catch { return [] }
}
