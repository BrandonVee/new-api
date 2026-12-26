export interface PaymentWindowHandle {
  name: string
  window: Window | null
}

function createPaymentWindowName(): string {
  const suffix =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`

  return `ai-gateway-payment-${suffix}`
}

/**
 * Open a payment tab while the click event is still active. The checkout URL
 * is only available after an API request, so opening it later can be blocked
 * by the browser's popup protection.
 */
export function openPaymentWindow(): PaymentWindowHandle {
  const name = createPaymentWindowName()

  if (typeof window === 'undefined') {
    return { name, window: null }
  }

  try {
    const paymentWindow = window.open('', name)
    if (paymentWindow) {
      paymentWindow.opener = null
    }
    return { name, window: paymentWindow }
  } catch {
    return { name, window: null }
  }
}

export function navigatePaymentWindow(
  paymentWindow: PaymentWindowHandle | null,
  url: string
): boolean {
  if (!url) {
    return false
  }

  if (paymentWindow?.window && !paymentWindow.window.closed) {
    try {
      paymentWindow.window.location.replace(url)
      return true
    } catch {
      // Fall back to opening the URL directly below.
    }
  }

  if (typeof window === 'undefined') {
    return false
  }

  try {
    return Boolean(window.open(url, '_blank', 'noopener,noreferrer'))
  } catch {
    return false
  }
}

export function closePaymentWindow(
  paymentWindow: PaymentWindowHandle | null
): void {
  if (!paymentWindow?.window || paymentWindow.window.closed) {
    return
  }

  try {
    paymentWindow.window.close()
  } catch {
    // The browser can reject closing a tab that is no longer script-owned.
  }
}
