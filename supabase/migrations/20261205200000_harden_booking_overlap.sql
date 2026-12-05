-- Prevent partner booking overlaps for inserts AND updates.
-- Uses local wall-clock timestamps (booking_date + booking_time), matching the
-- existing date/time schema. Half-open ranges allow back-to-back bookings.
create or replace function public.bap_booking_slot_range(
  p_booking_date date,
  p_booking_time time,
  p_duration_hours integer
) returns tsrange
language sql
immutable
strict
parallel safe
as $$
  select tsrange(
    (p_booking_date + p_booking_time)::timestamp,
    ((p_booking_date + p_booking_time) + make_interval(hours => p_duration_hours))::timestamp,
    '[)'
  );
$$;

revoke all on function public.bap_booking_slot_range(date,time,integer) from public, anon, authenticated;

create or replace function public.bap_enforce_booking_no_overlap()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_partner_id uuid;
begin
  if new.status not in ('requested','accepted','confirmed') then
    return new;
  end if;

  if new.partner_id is null or new.booking_date is null or new.booking_time is null
     or new.duration_hours is null or new.duration_hours < 1 or new.duration_hours > 24 then
    raise exception 'booking_datetime_and_valid_duration_required'
      using errcode = '22023';
  end if;

  -- Lock both partner keys in a stable order when an update moves a booking.
  for v_partner_id in
    select distinct x.partner_id
    from unnest(array[new.partner_id, case when tg_op = 'UPDATE' then old.partner_id else new.partner_id end]) as x(partner_id)
    where x.partner_id is not null
    order by x.partner_id
  loop
    perform pg_advisory_xact_lock(hashtextextended(v_partner_id::text, 0));
  end loop;

  if exists (
    select 1
    from public.bookings b
    where b.partner_id = new.partner_id
      and b.id <> new.id
      and b.status in ('requested','accepted','confirmed')
      and public.bap_booking_slot_range(b.booking_date,b.booking_time,coalesce(b.duration_hours,1))
          && public.bap_booking_slot_range(new.booking_date,new.booking_time,new.duration_hours)
  ) then
    raise exception 'partner_booking_overlap'
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;

revoke all on function public.bap_enforce_booking_no_overlap() from public, anon, authenticated;

drop trigger if exists trg_bap_enforce_booking_no_overlap on public.bookings;
create trigger trg_bap_enforce_booking_no_overlap
before insert or update on public.bookings
for each row execute function public.bap_enforce_booking_no_overlap();
