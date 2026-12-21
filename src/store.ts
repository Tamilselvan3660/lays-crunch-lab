import { createClient, SupabaseClient } from '@supabase/supabase-js';

export interface SellerRecord {
  id: string;
  email: string;
  country: string;
  website?: string;
  stripe_account_id: string;
  card_payments_status: string;
  requirements_status: string;
  payout_status: string;
}

export interface OrderRecord {
  id: string;
  order_code: string;
  items: unknown;
  order_mode: string;
  payment_method: string;
  customer_name: string | null;
  note: string | null;
  total_amount: number;
  status: string;
  stripe_payment_intent_id?: string | null;
  stripe_account_id?: string | null;
  application_fee_amount?: number | null;
}

const memSellers = new Map<string, SellerRecord>();
const memSellersByAcct = new Map<string, SellerRecord>();
const memOrders = new Map<string, OrderRecord>();
const memEvents = new Set<string>();

function getSupabaseAdmin(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
  if (!url || !key || url.includes('YOUR_PROJECT_ID')) return null;
  return createClient(url, key);
}

export async function upsertSeller(seller: SellerRecord): Promise<SellerRecord> {
  memSellers.set(seller.id, seller);
  memSellersByAcct.set(seller.stripe_account_id, seller);
  const sb = getSupabaseAdmin();
  if (sb) {
    try {
      await sb.from('sellers').upsert(
        {
          id: seller.id,
          email: seller.email,
          country: seller.country,
          website: seller.website ?? null,
          stripe_account_id: seller.stripe_account_id,
          card_payments_status: seller.card_payments_status,
          requirements_status: seller.requirements_status,
          payout_status: seller.payout_status,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'email' }
      );
    } catch (err) {
      console.warn('[Store] Supabase seller upsert fallback to memory:', (err as Error).message);
    }
  }
  return seller;
}

export async function getSellerById(id: string): Promise<SellerRecord | null> {
  const cached = memSellers.get(id);
  if (cached) return cached;
  const sb = getSupabaseAdmin();
  if (!sb) return null;
  const { data } = await sb.from('sellers').select('*').eq('id', id).maybeSingle();
  if (data) {
    memSellers.set(data.id, data as SellerRecord);
    if (data.stripe_account_id) memSellersByAcct.set(data.stripe_account_id, data as SellerRecord);
  }
  return (data as SellerRecord) ?? null;
}

export async function getSellerByAccountId(accountId: string): Promise<SellerRecord | null> {
  const cached = memSellersByAcct.get(accountId);
  if (cached) return cached;
  const sb = getSupabaseAdmin();
  if (!sb) return null;
  const { data } = await sb.from('sellers').select('*').eq('stripe_account_id', accountId).maybeSingle();
  if (data) {
    memSellers.set(data.id, data as SellerRecord);
    memSellersByAcct.set(accountId, data as SellerRecord);
  }
  return (data as SellerRecord) ?? null;
}

export async function saveOrder(order: OrderRecord): Promise<void> {
  memOrders.set(order.id, order);
  const sb = getSupabaseAdmin();
  if (sb) {
    try {
      await sb.from('orders').insert([order]);
    } catch (err) {
      console.warn('[Store] Supabase order insert fallback to memory:', (err as Error).message);
    }
  }
}

export async function updateOrderStatusByPaymentIntent(piId: string, status: string): Promise<void> {
  for (const order of memOrders.values()) {
    if (order.stripe_payment_intent_id === piId) {
      order.status = status;
    }
  }
  const sb = getSupabaseAdmin();
  if (sb) {
    try {
      await sb.from('orders').update({ status }).eq('stripe_payment_intent_id', piId);
    } catch (err) {
      console.warn('[Store] Supabase order status update skipped:', (err as Error).message);
    }
  }
}

export async function hasProcessedWebhook(eventId: string): Promise<boolean> {
  if (memEvents.has(eventId)) return true;
  const sb = getSupabaseAdmin();
  if (!sb) return false;
  const { data } = await sb.from('webhook_events').select('event_id').eq('event_id', eventId).maybeSingle();
  if (data) memEvents.add(eventId);
  return Boolean(data);
}

export async function markWebhookProcessed(eventId: string, eventType: string): Promise<void> {
  memEvents.add(eventId);
  const sb = getSupabaseAdmin();
  if (sb) {
    try {
      await sb.from('webhook_events').upsert({ event_id: eventId, event_type: eventType });
    } catch {
      // ignore duplicate race
    }
  }
}

