import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { getStripe, withStripeRetry, evaluateAccountReadiness } from '../stripe';
import { upsertSeller, getSellerById } from '../store';

export const connectRouter = Router();

function getPublicAppUrl(): string {
  const url = (process.env.APP_URL || '').replace(/\/+$/, '');
  if (!url || url.includes('localhost') || url.includes('127.0.0.1')) {
    throw new Error(
      'APP_URL must be a public non-localhost URL (e.g. ngrok/cloudflared tunnel or Netlify preview) for Stripe v2 Account Links.'
    );
  }
  return url;
}

async function createOnboardingLink(accountId: string, sellerId: string): Promise<string> {
  const stripe = getStripe();
  const baseUrl = getPublicAppUrl();
  const link = await withStripeRetry(() =>
    stripe.v2.core.accountLinks.create({
      account: accountId,
      use_case: {
        type: 'account_onboarding',
        account_onboarding: {
          refresh_url: `${baseUrl}/api/sellers/onboard/refresh?sellerId=${encodeURIComponent(sellerId)}`,
          return_url: `${baseUrl}/?onboarded=1&sellerId=${encodeURIComponent(sellerId)}`,
        },
      },
    })
  );
  return link.url;
}

/**
 * Creates a Stripe v2 connected account (or reuses existing server-stored seller)
 * and returns a fresh on-demand Stripe-hosted onboarding URL.
 */
connectRouter.post('/onboard', async (req: Request, res: Response) => {
  try {
    const email = String(req.body?.email || 'selvantamil84786@gmail.com').trim();
    const country = String(req.body?.country || 'US').trim().toUpperCase();
    const website = String(req.body?.website || 'https://phenomenal-monstera-b4d5dc.netlify.app').trim();
    const existingSellerId = req.body?.sellerId ? String(req.body.sellerId) : null;

    let seller = existingSellerId ? await getSellerById(existingSellerId) : null;

    if (!seller) {
      const stripe = getStripe();
      const sellerId = crypto.randomUUID();
      const account = await withStripeRetry(() =>
        stripe.v2.core.accounts.create(
          {
            contact_email: email,
            display_name: email.split('@')[0] || 'Crunch Lab Seller',
            identity: {
              country,
            },
            dashboard: 'full',
            defaults: {
              responsibilities: {
                fees_collector: 'stripe',
                losses_collector: 'stripe',
              },
            },
            configuration: {
              merchant: {
                capabilities: {
                  card_payments: { requested: true },
                },
              },
              customer: {},
            },
            include: ['configuration.merchant', 'configuration.customer', 'requirements'],
          },
          { idempotencyKey: `create-acct-${sellerId}` }
        )
      );

      const readiness = evaluateAccountReadiness(account);
      seller = await upsertSeller({
        id: sellerId,
        email,
        country,
        website,
        stripe_account_id: account.id,
        card_payments_status: readiness.cardPaymentsStatus,
        requirements_status: readiness.requirementsStatus,
        payout_status: 'ok',
      });
    }

    const onboardingUrl = await createOnboardingLink(seller.stripe_account_id, seller.id);
    res.json({
      sellerId: seller.id,
      stripeAccountId: seller.stripe_account_id,
      onboardingUrl,
      cardPaymentsStatus: seller.card_payments_status,
      isReady: seller.card_payments_status === 'active',
    });
  } catch (err: unknown) {
    const e = err as { message?: string; statusCode?: number };
    res.status(e.statusCode || 400).json({ error: e.message || 'Onboarding failed' });
  }
});

/**
 * Refresh endpoint for expired/used v2 Account Links: generates a new link on demand and redirects.
 */
connectRouter.get('/onboard/refresh', async (req: Request, res: Response) => {
  try {
    const sellerId = String(req.query.sellerId || '');
    const seller = await getSellerById(sellerId);
    if (!seller) {
      res.status(404).send('Seller not found. Please restart onboarding.');
      return;
    }
    const url = await createOnboardingLink(seller.stripe_account_id, seller.id);
    res.redirect(302, url);
  } catch (err: unknown) {
    res.status(400).send((err as Error).message);
  }
});

/**
 * Checks live v2 readiness (`configuration.merchant.capabilities.card_payments.status === 'active'`).
 */
connectRouter.get('/:sellerId/status', async (req: Request, res: Response) => {
  try {
    const seller = await getSellerById(String(req.params.sellerId || ''));
    if (!seller) {
      res.status(404).json({ error: 'Seller not found' });
      return;
    }
    const stripe = getStripe();
    const account = await withStripeRetry(() =>
      stripe.v2.core.accounts.retrieve(seller.stripe_account_id, {
        include: ['configuration.merchant', 'requirements'],
      })
    );
    const readiness = evaluateAccountReadiness(account);
    const updated = await upsertSeller({
      ...seller,
      card_payments_status: readiness.cardPaymentsStatus,
      requirements_status: readiness.requirementsStatus,
    });
    res.json({
      sellerId: updated.id,
      stripeAccountId: updated.stripe_account_id,
      cardPaymentsStatus: readiness.cardPaymentsStatus,
      requirementsStatus: readiness.requirementsStatus,
      payoutStatus: updated.payout_status,
      isReady: readiness.isReady,
    });
  } catch (err: unknown) {
    res.status(400).json({ error: (err as Error).message });
  }
});
