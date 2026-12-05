-- Manual UPI customer submission and admin verification.
-- Staged on a feature branch only; do not apply to production until reviewed and tested.

alter table public.bookings
  add column if not exists customer_payment_marked_at timestamptz;

create or replace function public.bap_customer_mark_manual_upi_paid(p_booking_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_booking public.bookings%rowtype;
  v_tx public.payment_transactions%rowtype;
  v_now timestamptz := now();
begin
  if auth.uid() is null then
    raise exception 'authentication_required' using errcode = '42501';
  end if;

  select * into v_booking
  from public.bookings
  where id = p_booking_id and customer_id = auth.uid()
  for update;

  if not found then
    raise exception 'booking_not_found_or_not_owned' using errcode = 'P0002';
  end if;

  if v_booking.status <> 'requested' or v_booking.payment_status <> 'pending' then
    raise exception 'booking_not_waiting_for_manual_payment' using errcode = '22023';
  end if;

  select * into v_tx
  from public.payment_transactions
  where booking_id = p_booking_id and provider = 'manual_upi'
  order by created_at desc
  limit 1
  for update;

  if not found then
    raise exception 'manual_upi_transaction_not_found' using errcode = 'P0002';
  end if;

  if v_tx.status = 'review' and coalesce(v_tx.metadata->>'customer_marked_paid','false') = 'true' then
    return jsonb_build_object('ok',true,'already_submitted',true,'booking_id',p_booking_id);
  end if;

  if v_tx.status <> 'pending' then
    raise exception 'manual_upi_transaction_not_pending' using errcode = '22023';
  end if;

  update public.payment_transactions
  set status = 'review',
      metadata = coalesce(metadata,'{}'::jsonb) ||
        jsonb_build_object(
          'customer_marked_paid',true,
          'customer_marked_paid_at',v_now,
          'confirmation_method','admin_bank_statement_check'
        ),
      updated_at = v_now
  where id = v_tx.id;

  update public.bookings
  set customer_payment_marked_at = v_now, updated_at = v_now
  where id = p_booking_id;

  insert into public.notifications(user_id,type,title,body,booking_id,data,priority)
  select p.id,'manual_upi_payment_submitted','Manual UPI payment submitted',
         'A customer marked a UPI payment as done. Verify the credit in the bank account before confirming.',
         p_booking_id,jsonb_build_object('booking_id',p_booking_id,'amount',v_booking.total_amount),'high'
  from public.user_profiles p
  where lower(coalesce(p.role,'')) in ('admin','super_admin','finance_admin');

  insert into public.audit_logs(actor_user_id,action,entity_type,entity_id,reason,before_data,after_data)
  values(auth.uid(),'booking.manual_upi_payment_submitted','booking',p_booking_id,
         'Customer marked manual UPI payment as done; bank verification is still required.',
         to_jsonb(v_booking),
         jsonb_build_object('payment_transaction_id',v_tx.id,'transaction_status','review','payment_status','pending'));

  return jsonb_build_object('ok',true,'booking_id',p_booking_id,'transaction_status','review','payment_status','pending');
end;
$$;

revoke all on function public.bap_customer_mark_manual_upi_paid(uuid) from public, anon;
grant execute on function public.bap_customer_mark_manual_upi_paid(uuid) to authenticated;

create or replace function public.bap_admin_confirm_manual_upi_payment(p_booking_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_booking public.bookings%rowtype;
  v_partner_user_id uuid;
  v_tx public.payment_transactions%rowtype;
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
    return jsonb_build_object('ok',true,'already_confirmed',true,'booking_id',v_booking.id);
  end if;

  if v_booking.payment_status <> 'pending' or v_booking.status <> 'requested' or v_booking.customer_payment_marked_at is null then
    raise exception 'booking_not_waiting_for_manual_payment' using errcode = '22023';
  end if;

  select * into v_tx
  from public.payment_transactions
  where booking_id = v_booking.id and provider = 'manual_upi'
  order by created_at desc
  limit 1
  for update;

  if not found or v_tx.status <> 'review'
     or coalesce(v_tx.metadata->>'customer_marked_paid','false') <> 'true' then
    raise exception 'customer_has_not_submitted_manual_payment' using errcode = '22023';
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

  update public.payment_transactions
  set status = 'captured',
      provider = 'manual_upi',
      provider_payment_id = null,
      provider_reference = null,
      metadata = coalesce(metadata,'{}'::jsonb) ||
        jsonb_build_object('confirmation_method','admin_bank_statement_check','confirmed_by',auth.uid(),'confirmed_at',now()),
      updated_at = now()
  where id = v_tx.id;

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

  return jsonb_build_object('ok',true,'booking_id',v_booking.id,'payment_status','held','transaction_id',v_tx.id);
end;
$$;

revoke all on function public.bap_admin_confirm_manual_upi_payment(uuid) from public, anon;
grant execute on function public.bap_admin_confirm_manual_upi_payment(uuid) to authenticated;
