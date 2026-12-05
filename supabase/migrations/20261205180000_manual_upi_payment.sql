alter table public.payment_transactions drop constraint if exists payment_transactions_status_check;
alter table public.payment_transactions add constraint payment_transactions_status_check check (status = any (array['pending','authorized','captured','failed','refunded','partially_refunded','review']));
create index if not exists payment_transactions_manual_upi_review_idx on public.payment_transactions(status,provider,created_at desc);

create or replace function public.bap_admin_capture_manual_upi(p_transaction_id uuid, p_booking_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  changed_tx integer;
  changed_booking integer;
begin
  update public.payment_transactions
     set status = 'captured',
         provider_reference = null,
         provider_payment_id = null,
         updated_at = now()
   where id = p_transaction_id
     and booking_id = p_booking_id
     and provider = 'manual_upi'
     and status = 'review'
     and metadata #>> '{manual_upi,submitted_at}' is not null;
  get diagnostics changed_tx = row_count;
  if changed_tx <> 1 then
    raise exception 'manual_upi_transaction_not_reviewable';
  end if;

  update public.bookings
     set payment_status = 'held',
         updated_at = now()
   where id = p_booking_id
     and payment_status = 'pending'
     and status = 'requested';
  get diagnostics changed_booking = row_count;
  if changed_booking <> 1 then
    raise exception 'manual_upi_booking_not_payable';
  end if;
  return true;
end;
$$;

revoke all on function public.bap_admin_capture_manual_upi(uuid, uuid) from public, anon, authenticated;
grant execute on function public.bap_admin_capture_manual_upi(uuid, uuid) to service_role;
