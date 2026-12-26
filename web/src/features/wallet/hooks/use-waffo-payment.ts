import i18next from 'i18next'
import { useState, useCallback } from 'react'
import { toast } from 'sonner'

import { handleServerError } from '@/lib/handle-server-error'
import {
  closePaymentWindow,
  navigatePaymentWindow,
  openPaymentWindow,
} from '@/lib/payment-window'

import { requestWaffoPayment, isApiSuccess } from '../api'
import { getPaymentErrorTranslation } from '../lib'

function getPaymentUrl(data: unknown): string | null {
  if (!data || typeof data !== 'object') {
    return null
  }

  if ('payment_url' in data && typeof data.payment_url === 'string') {
    return data.payment_url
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
 * Hook for handling Waffo payment processing
 */
export function useWaffoPayment() {
  const [processing, setProcessing] = useState(false)

  const processWaffoPayment = useCallback(
    async (topupAmount: number, payMethodIndex?: number) => {
      const paymentWindow = openPaymentWindow()
      setProcessing(true)

      try {
        const response = await requestWaffoPayment({
          amount: Math.floor(topupAmount),
          pay_method_index: payMethodIndex,
        })

        if (isApiSuccess(response)) {
          const paymentUrl = getPaymentUrl(response.data)

          if (paymentUrl) {
            if (!navigatePaymentWindow(paymentWindow, paymentUrl)) {
              toast.error(i18next.t('Unable to open payment page'))
            }
            toast.success(i18next.t('Redirecting to payment page...'))
            return true
          }
        }

        closePaymentWindow(paymentWindow)
        handleServerError(response, undefined, {
          title:
            getPaymentErrorTranslation(response) ??
            getErrorMessage(response.message, response.data),
        })
        return false
      } catch (error) {
        closePaymentWindow(paymentWindow)
        handleServerError(error, i18next.t('Payment request failed'))
        return false
      } finally {
        setProcessing(false)
      }
    },
    []
  )

  return { processing, processWaffoPayment }
}
