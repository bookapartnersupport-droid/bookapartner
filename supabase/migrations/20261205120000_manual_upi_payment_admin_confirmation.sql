-- Manual UPI payment confirmation: admin-only, atomic finalization.
-- This migration is staged on feature/manual-upi-payment-review and is NOT applied to production.
create or replace function public.bap_admin_confirm_manual_upi_payment(p_booking_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_booking public.bookings%rowtype;
  v_partner_user_id uuid;
  v_tx_id uuid;
  v_after jsonb;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'admin_required' using errcode = '42501';
  end if;

  select * into v_booking
  from public.bookings
  where id = p_booking_id
  for update;

  if not found then
    raise exception 'booking_not_found' using errcode = 'P0002';
  end if;

  if v_booking.payment_status in ('held','received') then
    return jsonb_build_object('ok', true, 'already_confirmed', true, 'booking_id', v_booking.id);
  end if;

  if v_booking.payment_status <> 'pending' or v_booking.status <> 'requested' then
    raise exception 'booking_not_waiting_for_manual_payment' using errcode = '22023';
  end if;

  select p.user_id into v_partner_user_id
  from public.partners p
  where p.id = v_booking.partner_id
    and p.active = true
    and p.verification_status = 'approved';

  if v_partner_user_id is null then
    raise exception 'approved_partner_not_found' using errcode = '22023';
  end if;

  update public.bookings
  set payment_status = 'held',
      payout_status = 'locked',
      updated_at = now()
  where id = v_booking.id;

  select id into v_tx_id
  from public.payment_transactions
  where booking_id = v_booking.id
  order by created_at desc
  limit 1
  for update;

  if v_tx_id is null then
    insert into public.payment_transactions
      (booking_id, customer_id, amount, currency, status, provider, metadata)
    values
      (v_booking.id, v_booking.customer_id, v_booking.total_amount, 'INR',
       'captured', 'manual_upi',
       jsonb_build_object('confirmation_method','admin_bank_statement_check','confirmed_by',auth.uid()))
    returning id into v_tx_id;
  else
    update public.payment_transactions
    set status = 'captured',
        provider = 'manual_upi',
        provider_payment_id = null,
        provider_reference = null,
        metadata = coalesce(metadata,'{}'::jsonb) ||
          jsonb_build_object('confirmation_method','admin_bank_statement_check','confirmed_by',auth.uid()),
        updated_at = now()
    where id = v_tx_id;
  end if;

  insert into public.notifications(user_id,type,title,body,booking_id,data,priority)
  values
    (v_partner_user_id,'booking_payment_verified','New paid booking request',
     'Customer payment has been verified. Please review the booking request.',
     v_booking.id,jsonb_build_object('booking_id',v_booking.id),'high'),
    (v_booking.customer_id,'payment_verified','Payment verified',
     'Your payment has been verified. Your booking is now waiting for partner acceptance.',
     v_booking.id,jsonb_build_object('booking_id',v_booking.id),'normal');

  v_after := jsonb_build_object(
    'booking_id',v_booking.id,
    'payment_status','held',
    'booking_status',v_booking.status,
    'payment_provider','manual_upi'
  );

  insert into public.audit_logs(actor_user_id,action,entity_type,entity_id,reason,before_data,after_data)
  values(auth.uid(),'booking.manual_upi_payment_confirmed','booking',v_booking.id,
         'Admin verified incoming UPI payment in bank account',
         to_jsonb(v_booking),v_after);

  return jsonb_build_object('ok',true,'booking_id',v_booking.id,'payment_status','held','transaction_id',v_tx_id);
end;
$$;

revoke all on function public.bap_admin_confirm_manual_upi_payment(uuid) from public, anon;
grant execute on function public.bap_admin_confirm_manual_upi_payment(uuid) to authenticated;
