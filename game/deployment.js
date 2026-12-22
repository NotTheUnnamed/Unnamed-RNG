const deployments = 'https://api.github.com/repos/NotTheUnnamed/Unnamed-RNG/deployments'
let lastChecked = -Infinity, lastPublished, checking

export async function siteTime() {
  const url = new URL('../art/star.svg?time', import.meta.url)
  const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(3500) })
  return responseTime(response)
}

export function responseTime(response) {
  const stamp = Date.parse(response.headers.get('Date'))
  const age = Number(response.headers.get('Age')) || 0
  if (!response.ok || !Number.isFinite(stamp) || age < 0) throw Error('Could not verify the current time.')
  return stamp + age * 1000
}

export async function latestPublishedAt() {
  if (checking) return checking
  if (Date.now() - lastChecked < 60000) return lastPublished
  lastChecked = Date.now()
  const signal = AbortSignal.timeout(6000)
  const get = async (url) => {
    const response = await fetch(url, { cache: 'no-cache', signal })
    if (!response.ok) throw Error('Could not check GitHub Pages deployments.')
    return response.json()
  }
  checking = (async () => {
    const recent = await get(deployments + '?environment=github-pages&ref=published&per_page=5')
    for (const { id } of recent) {
      const [status] = await get(deployments + '/' + id + '/statuses?per_page=1')
      const time = Date.parse(status?.created_at)
      if (status?.state === 'success' && Number.isFinite(time)) return new Date(time)
    }
  })().then((date) => (lastPublished = date || lastPublished), () => lastPublished)
    .finally(() => { checking = null })
  return checking
}
