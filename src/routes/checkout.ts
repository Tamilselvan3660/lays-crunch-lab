import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { getStripe, withStripeRetry, evaluateAccountReadiness } from '../stripe';
import { getSellerById, saveOrder, upsertSeller } from '../store';

export const checkoutRouter = Router();

// Server-authoritative pricing in smallest currency unit (cents)
const PACK_PRICE_CENTS = 598;
const PLATFORM_FEE_PER_PACK_CENTS = 75;
const ALLOWED_FLAVORS = new Set([
  'Classic',
  'Sour Cream & Onion',
  'Smokehouse BBQ',
  'Salt & Vinegar',
  'Inferno Red',
  'Cheddar & Sour Cream',
  'Garden Medley',
  'Honey Chili Heat',
]);

interface PackItemInput {
  qty?: number;
  flavors?: string[];
}

/**
 * Creates a Direct Charge PaymentIntent on the connected account using `Stripe-Account` header
 * and `application_fee_amount` computed strictly on the server.
 */
checkoutRouter.post('/payment-intent', async (req: Request, res: Response) => {
  try {
    const sellerId = String(req.body?.sellerId || '');
    const items = Array.isArray(req.body?.items) ? (req.body.items as PackItemInput[]) : [];
    const orderMode = String(req.body?.orderMode || 'Standard Delivery (Free)');
    const customerName = req.body?.customerName ? String(req.body.customerName).trim() : null;
    const note = req.body?.note ? String(req.body.note).trim() : null;

    if (!sellerId || items.length === 0) {
      res.status(400).json({ error: 'sellerId and at least one 3-Pack item are required.' });
      return;
    }

    const seller = await getSellerById(sellerId);
    if (!seller) {
      res.status(404).json({ error: 'Seller not found. Onboard a seller first.' });
      return;
    }

    const stripe = getStripe();
    const account = await withStripeRetry(() =>
      stripe.v2.core.accounts.retrieve(seller.stripe_account_id, {
        include: ['configuration.merchant', 'requirements'],
      })
    );
    const readiness = evaluateAccountReadiness(account);
    await upsertSeller({
      ...seller,
      card_payments_status: readiness.cardPaymentsStatus,
      requirements_status: readiness.requirementsStatus,
    });

    if (!readiness.isReady) {
      res.status(409).json({
        error: `Seller is not ready for card payments (card_payments status: ${readiness.cardPaymentsStatus}). Complete onboarding first.`,
        cardPaymentsStatus: readiness.cardPaymentsStatus,
        needsOnboarding: true,
      });
      return;
    }

    let totalPacks = 0;
    for (const pack of items) {
      const qty = Math.max(1, Math.min(20, Math.floor(Number(pack.qty || 1))));
      const flavors = Array.isArray(pack.flavors) ? pack.flavors : [];
      if (flavors.length !== 3 || flavors.some((f) => !ALLOWED_FLAVORS.has(f))) {
        res.status(400).json({ error: 'Each pack must contain 3 valid flavors.' });
        return;
      }
      totalPacks += qty;
    }

    const amountCents = totalPacks * PACK_PRICE_CENTS;
    const applicationFeeCents = totalPacks * PLATFORM_FEE_PER_PACK_CENTS;
    const orderId = crypto.randomUUID();
    const orderCode = '#LAYS-' + Math.floor(1000 + Math.random() * 9000);

    const pi = await withStripeRetry(() =>
      stripe.paymentIntents.create(
        {
          amount: amountCents,
          currency: 'usd',
          application_fee_amount: applicationFeeCents,
          automatic_payment_methods: { enabled: true },
          description: `Lay's Crunch Lab ${totalPacks}x 3-Pack (${orderCode})`,
          metadata: {
            order_id: orderId,
            order_code: orderCode,
            seller_id: seller.id,
          },
        },
        {
          stripeAccount: seller.stripe_account_id,
          idempotencyKey: `pi-${orderId}`,
        }
      )
    );

    await saveOrder({
      id: orderId,
      order_code: orderCode,
      items,
      order_mode: orderMode,
      payment_method: 'Credit / Debit Card (Stripe)',
      customer_name: customerName,
      note,
      total_amount: Number((amountCents / 100).toFixed(2)),
      status: 'Awaiting Payment',
      stripe_payment_intent_id: pi.id,
      stripe_account_id: seller.stripe_account_id,
      application_fee_amount: applicationFeeCents,
    });

    res.json({
      orderId,
      orderCode,
      clientSecret: pi.client_secret,
      stripeAccount: seller.stripe_account_id,
      amountCents,
      applicationFeeCents,
    });
  } catch (err: unknown) {
    const e = err as { type?: string; message?: string; statusCode?: number };
    res.status(e.statusCode || 400).json({ error: e.message || 'PaymentIntent creation failed' });
  }
});

