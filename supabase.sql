create table retailers (id text primary key, name text not null, pw_hash text not null, created_at timestamptz default now());
create table cards (
  id text primary key, retailer_id text references retailers(id), pw_hash text,
  data jsonb not null default '{}', active boolean not null default true,
  scans int not null default 0, reviews int not null default 0, created_at timestamptz default now());
create table orders (
  id bigserial primary key, card_id text references cards(id), no int, who text,
  items jsonb, total int, status text not null default 'new', created_at timestamptz default now());
create index on cards(retailer_id);
create index on orders(card_id);
alter table retailers enable row level security;
alter table cards enable row level security;
alter table orders enable row level security;
create sequence card_seq start 10001;
create function take_cards(n int) returns bigint language plpgsql as $$
declare s bigint; begin s := nextval('card_seq'); perform setval('card_seq', s + n - 1); return s; end $$;

grant select, insert, update on table public.cards, public.retailers, public.orders to service_role;
grant usage on sequence public.orders_id_seq to service_role;
grant update on sequence public.card_seq to service_role;
revoke execute on function public.take_cards(int) from public, anon, authenticated;
grant execute on function public.take_cards(int) to service_role;

-- Password viewing columns (run once on an existing database too)
alter table retailers add column if not exists pw_enc text;
alter table cards add column if not exists pw_enc text;
