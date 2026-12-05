begin;

grant select, insert, update on table public.cards, public.retailers, public.orders to service_role;
grant usage on sequence public.orders_id_seq to service_role;
grant update on sequence public.card_seq to service_role;
revoke execute on function public.take_cards(int) from public, anon, authenticated;
grant execute on function public.take_cards(int) to service_role;

commit;
