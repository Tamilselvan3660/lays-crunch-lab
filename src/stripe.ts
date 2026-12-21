import Stripe from 'stripe';

export const STRIPE_API_VERSION = '2026-12-16.endive' as Stripe.LatestApiVersion;

let stripeSingleton: Stripe | null = null;

/**
 * Returns the pinned Stripe client using a sandbox secret key only.
 */
export function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY || '';
  if (!key) {
    throw new Error('STRIPE_SECRET_KEY is not configured');
  }
  if (key.startsWith('sk_live_') || key.startsWith('rk_live_')) {
    throw new Error('Live Stripe keys are forbidden. Use sandbox keys (sk_test_ / rk_test_) only.');
  }
  if (!stripeSingleton) {
    stripeSingleton = new Stripe(key, {
      apiVersion: STRIPE_API_VERSION,
      maxNetworkRetries: 2,
    });
  }
  return stripeSingleton;
}

/**
 * Retries transient Stripe connection/rate-limit/5xx errors with exponential backoff.
 */
export async function withStripeRetry<T>(fn: () => Promise<T>, retries = 3): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err: unknown) {
      const e = err as { type?: string; statusCode?: number; message?: string };
      const isTransient =
        e?.type === 'StripeConnectionError' ||
        e?.type === 'StripeAPIError' ||
        e?.statusCode === 429 ||
        (typeof e?.statusCode === 'number' && e.statusCode >= 500);

      if (!isTransient || attempt >= retries) {
        if (e?.type === 'StripeInvalidRequestError') {
          console.error('[Stripe Bug / InvalidRequest]', e.message);
        }
        throw err;
      }
      const delayMs = 300 * Math.pow(2, attempt);
      attempt++;
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
}

export interface SellerReadiness {
  cardPaymentsStatus: string;
  isReady: boolean;
  requirementsStatus: string;
}

/**
 * Evaluates v2 connected account readiness strictly from merchant.capabilities.card_payments.status.
 */
export function evaluateAccountReadiness(account: Stripe.V2.Core.Account): SellerReadiness {
  const cardPaymentsStatus =
    account.configuration?.merchant?.capabilities?.card_payments?.status ?? 'inactive';
  const requirementsStatus =
    account.requirements?.summary?.minimum_deadline?.status ?? 'none';

  return {
    cardPaymentsStatus,
    isReady: cardPaymentsStatus === 'active',
    requirementsStatus,
  };
}

