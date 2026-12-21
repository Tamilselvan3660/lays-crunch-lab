-- Run this in your Supabase SQL Editor to create the tables for Lay's Crunch Lab

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_code text not null,
  items jsonb not null,
  order_mode text not null,
  payment_method text not null,
  customer_name text,
  note text,
  total_amount numeric(10, 2) not null,
  status text not null default 'Order Confirmed',
  created_at timestamptz not null default now()
);

create table if not exists public.signups (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  created_at timestamptz not null default now()
);

alter table public.orders enable row level security;
alter table public.signups enable row level security;

-- Allow anonymous concept-app inserts & status updates from the browser
create policy "Allow public select orders"
  on public.orders for select
  to public
  using (true);

create policy "Allow public insert orders"
  on public.orders for insert
  to public
  with check (true);

create policy "Allow public update order status"
  on public.orders for update
  to public
  using (true)
  with check (true);

create table if not exists public.sellers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  country text not null default 'US',
  website text,
  stripe_account_id text unique,
  card_payments_status text not null default 'inactive',
  requirements_status text not null default 'currently_due',
  payout_status text not null default 'ok',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.webhook_events (
  event_id text primary key,
  event_type text not null,
  processed_at timestamptz not null default now()
);

alter table public.orders
  add column if not exists stripe_payment_intent_id text,
  add column if not exists stripe_account_id text,
  add column if not exists application_fee_amount integer;

alter table public.sellers enable row level security;
alter table public.webhook_events enable row level security;

create policy "Allow public insert signups"
  on public.signups for insert
  to public
  with check (true);

