alter table public.payment_transactions drop constraint if exists payment_transactions_status_check;
alter table public.payment_transactions add constraint payment_transactions_status_check check (status = any (array['pending','authorized','captured','failed','refunded','partially_refunded','review']));
create index if not exists payment_transactions_manual_upi_review_idx on public.payment_transactions(status,provider,created_at desc);
