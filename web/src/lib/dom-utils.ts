import {
  DEFAULT_LOGO,
  DEFAULT_SYSTEM_NAME,
  KAIMING_ENERGY_BRAND_LOGO,
  resolveSystemLogo,
  resolveSystemName,
} from './constants'

export function applySiteBrandingToDom(systemName: unknown, logo: unknown) {
  if (typeof document === 'undefined') return

  const name = resolveSystemName(systemName)
  const title = name === DEFAULT_SYSTEM_NAME ? '开明能源' : name
  document.title = title
  document.querySelector('meta[name="title"]')?.setAttribute('content', title)

  const resolvedLogo = resolveSystemLogo(logo)
  const url =
    resolvedLogo === DEFAULT_LOGO ? KAIMING_ENERGY_BRAND_LOGO : resolvedLogo
  try {
    const next = new URL(url, window.location.href).href
    const existing =
      document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]')
    if (existing.length === 1 && existing[0].href === next) return
    const link = document.createElement('link')
    link.rel = 'icon'
    link.href = url
    existing.forEach((l) => l.remove())
    document.head.appendChild(link)
  } catch {
    // Ignore malformed URLs
  }
}
