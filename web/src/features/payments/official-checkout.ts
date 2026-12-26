import i18next from 'i18next'
import { toast } from 'sonner'

import {
  closePaymentWindow,
  navigatePaymentWindow,
  openPaymentWindow,
} from '@/lib/payment-window'

import { createOfficialCheckout, type OfficialCheckout } from './api'

export async function startOfficialCheckout(
  request: Parameters<typeof createOfficialCheckout>[0],
  expectedType?: 'qr' | 'redirect'
): Promise<OfficialCheckout> {
  // The method list is only a hint. The validated order decides how to pay.
  const reserveTab =
    request.payment_method === 'alipay_official' && expectedType !== 'qr'
  const tab = reserveTab ? openPaymentWindow() : null
  try {
    const checkout = await createOfficialCheckout(request)
    if (
      checkout.checkout_type !== 'redirect' ||
      !checkout.pay_url ||
      checkout.expires_at * 1000 <= Date.now()
    ) {
      closePaymentWindow(tab)
      return checkout
    }
    const target = reserveTab ? tab : openPaymentWindow()
    if (!navigatePaymentWindow(target, checkout.pay_url)) {
      // The order dialog keeps a manual link and polls for confirmation.
      toast.error(i18next.t('Unable to open payment page'))
    }
    return checkout
  } catch (error) {
    closePaymentWindow(tab)
    throw error
  }
}
