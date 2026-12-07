import { afterEach, beforeEach, expect, test } from 'vitest'

import { applySiteBrandingToDom } from '../dom-utils'

let originalHead: string

beforeEach(() => {
  originalHead = document.head.innerHTML
  document.head.innerHTML = `
    <title>Ai-gateway</title>
    <meta name="title" content="Ai-gateway" />
    <link rel="icon" href="/kaiming-energy-mark.svg" />
  `
})

afterEach(() => {
  document.head.innerHTML = originalHead
})

test.each([
  { systemName: undefined, logo: undefined },
  { systemName: 'Ai-gateway', logo: '/kaiming-energy-mark.svg' },
  { systemName: 'New API', logo: '/logo.png' },
])(
  'uses Kaiming Energy tab branding for $systemName and $logo',
  ({ systemName, logo }) => {
    applySiteBrandingToDom(systemName, logo)

    expect(document.title).toBe('开明能源')
    expect(document.head.querySelector('meta[name="title"]')).toHaveAttribute(
      'content',
      '开明能源'
    )
    const icons = document.head.querySelectorAll('link[rel~="icon"]')
    expect(icons).toHaveLength(1)
    expect(icons[0]).toHaveAttribute('href', '/kaiming-energy/logo-seal.png')
  }
)

test('updates the browser tab when site settings provide custom branding', () => {
  applySiteBrandingToDom(undefined, undefined)
  applySiteBrandingToDom('Example Site', '/custom-brand.svg')

  expect(document.title).toBe('Example Site')
  expect(document.head.querySelector('link[rel~="icon"]')).toHaveAttribute(
    'href',
    '/custom-brand.svg'
  )
})
