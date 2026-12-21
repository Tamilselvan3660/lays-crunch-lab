import { Router, Request, Response } from 'express';
import Stripe from 'stripe';
import { getStripe, evaluateAccountReadiness } from '../stripe';
import {
  getSellerByAccountId,
  upsertSeller,
  updateOrderStatusByPaymentIntent,
  hasProcessedWebhook,
  markWebhookProcessed,
} from '../store';

export const webhookRouter = Router();

/**
 * Handles both v2 thin EventNotifications and standard v1 snapshot Events.
 * Fails closed if STRIPE_WEBHOOK_SECRET is missing.
 */
webhookRouter.post('/', async (req: Request, res: Response) => {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    res.status(500).json({ error: 'Webhook secret not configured (fail-closed).' });
    return;
  }

  const sig = req.headers['stripe-signature'];
  if (!sig || typeof sig !== 'string') {
    res.status(400).json({ error: 'Missing stripe-signature header.' });
    return;
  }

  const stripe = getStripe();
  const rawBody = req.body as Buffer;

  // 1) Try v2 thin EventNotification first
  try {
    const eventNotif = stripe.parseEventNotification(rawBody, sig, secret);
    if (await hasProcessedWebhook(eventNotif.id)) {
      res.status(200).json({ received: true, duplicate: true });
      return;
    }

    const type = eventNotif.type;
    if (
      type === 'v2.core.account.updated' ||
      type === 'v2.core.account[requirements].updated' ||
      type.startsWith('v2.core.account[configuration.')
    ) {
      const accountId = (eventNotif as { related_object?: { id?: string } }).related_object?.id;
      if (accountId) {
        const account = await stripe.v2.core.accounts.retrieve(accountId, {
          include: ['configuration.merchant', 'requirements'],
        });
        const seller = await getSellerByAccountId(accountId);
        if (seller) {
          const readiness = evaluateAccountReadiness(account);
          await upsertSeller({
            ...seller,
            card_payments_status: readiness.cardPaymentsStatus,
            requirements_status: readiness.requirementsStatus,
          });
        }
      }
    }

    await markWebhookProcessed(eventNotif.id, type);
    res.status(200).json({ received: true, v2: true, type });
    return;
  } catch {
    // Not a v2 thin event notification; fall through to standard v1 webhook verification
  }

  // 2) Standard v1 Event verification
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, sig, secret);
  } catch (err: unknown) {
    res.status(400).json({ error: `Webhook signature verification failed: ${(err as Error).message}` });
    return;
  }

  if (await hasProcessedWebhook(event.id)) {
    res.status(200).json({ received: true, duplicate: true });
    return;
  }

  switch (event.type) {
    case 'payment_intent.succeeded': {
      const pi = event.data.object as Stripe.PaymentIntent;
      await updateOrderStatusByPaymentIntent(pi.id, 'Order Confirmed (Paid)');
      break;
    }
    case 'payment_intent.payment_failed': {
      const pi = event.data.object as Stripe.PaymentIntent;
      await updateOrderStatusByPaymentIntent(pi.id, 'Payment Failed');
      break;
    }
    case 'charge.refunded': {
      const charge = event.data.object as Stripe.Charge;
      if (typeof charge.payment_intent === 'string') {
        await updateOrderStatusByPaymentIntent(charge.payment_intent, 'Refunded');
      }
      break;
    }
    case 'charge.dispute.created': {
      const dispute = event.data.object as Stripe.Dispute;
      if (typeof dispute.payment_intent === 'string') {
        await updateOrderStatusByPaymentIntent(dispute.payment_intent, 'Disputed');
      }
      break;
    }
    case 'payout.failed': {
      const accountId = event.account;
      if (accountId) {
        const seller = await getSellerByAccountId(accountId);
        if (seller) {
          await upsertSeller({ ...seller, payout_status: 'failed' });
        }
      }
      break;
    }
    default:
      break;
  }

  await markWebhookProcessed(event.id, event.type);
  res.status(200).json({ received: true, type: event.type });
});

