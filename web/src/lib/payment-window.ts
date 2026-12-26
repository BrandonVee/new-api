import i18next from 'i18next'
import { toast } from 'sonner'

import { isHttpUrl } from './content-format'

// Reserve a tab during the click, before the checkout request loses user activation.
export function openPaymentWindow(): Window | null {
  let tab: Window | null = null
  try {
    tab = window.open('', '_blank')
    if (tab) {
      tab.opener = null
      tab.document.title = i18next.t('Loading...')
      tab.document.body.textContent = tab.document.title
    }
    return tab
  } catch {
    closePaymentWindow(tab)
    return null
  }
}

export function closePaymentWindow(tab: Window | null): void {
  if (tab && !tab.closed) tab.close()
}

export function navigatePaymentWindow(
  tab: Window | null,
  url: string,
  params?: Record<string, unknown>
): boolean {
  if (!tab || tab.closed || !isHttpUrl(url)) return false
  try {
    if (!params) {
      tab.location.replace(url)
      return true
    }

    // Submit from the reserved tab itself, including on Safari.
    const doc = tab.document
    const form = doc.createElement('form')
    form.action = url
    form.method = 'POST'
    for (const [key, value] of Object.entries(params)) {
      const input = doc.createElement('input')
      input.type = 'hidden'
      input.name = key
      input.value = String(value)
      form.appendChild(input)
    }
    doc.body.appendChild(form)
    form.submit()
    return true
  } catch {
    closePaymentWindow(tab)
    return false
  }
}

// A blocked tab still has a valid order. Let the user open it without ordering twice.
export function showPaymentPage(
  tab: Window | null,
  url: string,
  params?: Record<string, unknown>
): boolean {
  if (typeof url !== 'string' || !isHttpUrl(url)) {
    closePaymentWindow(tab)
    toast.error(i18next.t('Invalid payment redirect URL'))
    return false
  }
  if (navigatePaymentWindow(tab, url, params)) {
    toast.success(i18next.t('Payment page opened'))
    return true
  }
  toast.error(i18next.t('Unable to open payment page'), {
    duration: Infinity,
    closeButton: true,
    action: {
      label: i18next.t('Open in new tab'),
      onClick: (event) => {
        if (!navigatePaymentWindow(openPaymentWindow(), url, params)) {
          event.preventDefault()
        }
      },
    },
  })
  return true
}
