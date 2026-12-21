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

create policy "Allow public insert signups"
  on public.signups for insert
  to public
  with check (true);

