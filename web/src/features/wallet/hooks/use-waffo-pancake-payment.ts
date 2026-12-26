import i18next from 'i18next'
import { useState, useCallback } from 'react'

import { handleServerError } from '@/lib/handle-server-error'
import {
  closePaymentWindow,
  showPaymentPage,
  openPaymentWindow,
} from '@/lib/payment-window'

import { requestWaffoPancakePayment, isApiSuccess } from '../api'
import { getPaymentErrorTranslation } from '../lib'

function getCheckoutUrl(data: unknown): string | null {
  if (!data || typeof data !== 'object') {
    return null
  }

  if ('checkout_url' in data && typeof data.checkout_url === 'string') {
    return data.checkout_url
  }

  return null
}

function getErrorMessage(message: string | undefined, data: unknown): string {
  if (typeof data === 'string' && data.trim()) {
    return data
  }

  return (
    (message && message !== 'success' ? message : undefined) ||
    i18next.t('Payment request failed')
  )
}

/**
 * Hook for the Waffo Pancake hosted-checkout flow.
 *
 * Open the checkout in a tab created from the user's confirmation click. The
 * checkout URL is only available after the API request completes.
 */
export function useWaffoPancakePayment() {
  const [processing, setProcessing] = useState(false)

  const processWaffoPancakePayment = useCallback(
    async (topupAmount: number) => {
      const paymentWindow = openPaymentWindow()
      setProcessing(true)

      try {
        const response = await requestWaffoPancakePayment({
          amount: Math.floor(topupAmount),
        })

        if (isApiSuccess(response)) {
          const checkoutUrl = getCheckoutUrl(response.data)

          if (checkoutUrl) {
            return showPaymentPage(paymentWindow, checkoutUrl)
          }
        }

        closePaymentWindow(paymentWindow)
        handleServerError(response, undefined, {
          title:
            getPaymentErrorTranslation(response) ??
            getErrorMessage(response.message, response.data),
        })
        return false
      } catch (_error) {
        closePaymentWindow(paymentWindow)
        handleServerError(_error, i18next.t('Payment request failed'))
        return false
      } finally {
        setProcessing(false)
      }
    },
    []
  )

  return { processing, processWaffoPancakePayment }
}
