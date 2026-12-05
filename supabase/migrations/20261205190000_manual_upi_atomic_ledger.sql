-- Keep payment capture and its financial-ledger entry in one database transaction.
-- This prevents a captured booking payment from being committed without its ledger record.
create or replace function public.bap_admin_capture_manual_upi(
  p_transaction_id uuid,
  p_booking_id uuid,
  p_admin_id uuid,
  p_note text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  tx public.payment_transactions%rowtype;
  bk public.bookings%rowtype;
begin
  select * into tx
    from public.payment_transactions
   where id = p_transaction_id
     and booking_id = p_booking_id
     and provider = 'manual_upi'
   for update;

  if not found then
    raise exception 'manual_upi_transaction_not_found';
  end if;
  if tx.status <> 'review'
     or tx.metadata #>> '{manual_upi,submitted_at}' is null then
    raise exception 'manual_upi_transaction_not_reviewable';
  end if;

  select * into bk
    from public.bookings
   where id = p_booking_id
   for update;

  if not found
     or bk.payment_status <> 'pending'
     or bk.status <> 'requested'
     or tx.customer_id is distinct from bk.customer_id
     or tx.amount <> bk.total_amount then
    raise exception 'manual_upi_booking_not_payable_or_amount_mismatch';
  end if;

  update public.payment_transactions
     set status = 'captured',
         provider_reference = null,
         provider_payment_id = null,
         metadata = jsonb_set(
           coalesce(metadata, '{}'::jsonb),
           '{manual_upi}',
           coalesce(metadata->'manual_upi', '{}'::jsonb) ||
             jsonb_build_object(
               'verified_by', p_admin_id,
               'verified_at', now(),
               'admin_note', left(coalesce(p_note, ''), 500)
             )
         ),
         updated_at = now()
   where id = p_transaction_id;

  update public.bookings
     set payment_status = 'held',
         updated_at = now()
   where id = p_booking_id;

  if not exists (
    select 1 from public.financial_ledger
     where entry_type = 'booking_payment_captured'
       and provider = 'manual_upi'
       and metadata->>'transaction_id' = p_transaction_id::text
  ) then
    insert into public.financial_ledger (
      booking_id, user_id, entry_type, direction, amount, currency,
      status, provider, provider_reference, metadata
    ) values (
      bk.id, bk.customer_id, 'booking_payment_captured', 'debit',
      tx.amount, 'INR', 'held', 'manual_upi', null,
      jsonb_build_object('transaction_id', p_transaction_id, 'verified_by', p_admin_id)
    );
  end if;

  return true;
end;
$$;

revoke all on function public.bap_admin_capture_manual_upi(uuid, uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.bap_admin_capture_manual_upi(uuid, uuid, uuid, text) to service_role;
