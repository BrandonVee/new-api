/**
 * Application-wide constants
 */

// System Configuration Defaults
export const DEFAULT_SYSTEM_NAME = 'Ai-gateway'
export const DEFAULT_LOGO = '/kaiming-energy-mark.svg'
export const KAIMING_ENERGY_BRAND_LOGO = '/kaiming-energy/logo-seal.png'
export const KAIMING_ENERGY_WEBSITE_URL = 'https://kaimingenergy.com/'

export function resolveDocsLink(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return '/'
  const link = value.trim()
  if (link.startsWith('/') && !link.startsWith('//')) return link

  try {
    const url = new URL(link)
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      /(^|\.)newapi\.(pro|ai)$/i.test(url.hostname)
    ) {
      return '/'
    }
    return link
  } catch {
    return '/'
  }
}

export function resolveSystemLogo(value: unknown): string {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    value === '/logo.png' ||
    value === '/ai-gateway-logo.png'
  ) {
    return DEFAULT_LOGO
  }
  return value
}

export function resolveSystemName(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return DEFAULT_SYSTEM_NAME
  if (
    ['new api', 'newapi', 'new-api', 'ai-gateway', 'ai- gateway'].includes(
      value.trim().toLowerCase()
    )
  ) {
    return DEFAULT_SYSTEM_NAME
  }
  return value
}

// LocalStorage Keys
export const STORAGE_KEYS = {
  SYSTEM_NAME: 'system_name',
  LOGO: 'logo',
  FOOTER_HTML: 'footer_html',
} as const
