-- Regression checks for booking slot overlap. No booking/customer/partner rows are inserted.
do $$
declare
  v_trigger text;
begin
  -- Partial overlap on the same day.
  if not (public.bap_booking_slot_range(date '2026-12-10', time '10:00', 2)
          && public.bap_booking_slot_range(date '2026-12-10', time '11:00', 1)) then
    raise exception 'FAIL: same-day partial overlap was not detected';
  end if;

  -- A new slot fully containing an existing slot.
  if not (public.bap_booking_slot_range(date '2026-12-10', time '09:00', 4)
          && public.bap_booking_slot_range(date '2026-12-10', time '10:00', 1)) then
    raise exception 'FAIL: containing overlap was not detected';
  end if;

  -- Half-open ranges allow exact back-to-back bookings.
  if (public.bap_booking_slot_range(date '2026-12-10', time '10:00', 2)
      && public.bap_booking_slot_range(date '2026-12-10', time '12:00', 1)) then
    raise exception 'FAIL: adjacent bookings were incorrectly treated as overlapping';
  end if;

  -- Cross-midnight overlap: previous-day booking ends after midnight.
  if not (public.bap_booking_slot_range(date '2026-12-10', time '23:00', 3)
          && public.bap_booking_slot_range(date '2026-12-11', time '01:00', 1)) then
    raise exception 'FAIL: cross-midnight overlap was not detected';
  end if;

  -- Different-day non-overlap.
  if (public.bap_booking_slot_range(date '2026-12-10', time '10:00', 1)
      && public.bap_booking_slot_range(date '2026-12-11', time '10:00', 1)) then
    raise exception 'FAIL: non-overlapping dates were treated as overlapping';
  end if;

  select pg_get_triggerdef(t.oid) into v_trigger
  from pg_trigger t
  where t.tgrelid = 'public.bookings'::regclass
    and t.tgname = 'trg_bap_enforce_booking_no_overlap'
    and not t.tgisinternal;

  if v_trigger is null or v_trigger not ilike '%INSERT OR UPDATE%' then
    raise exception 'FAIL: overlap trigger must guard both INSERT and UPDATE';
  end if;
end;
$$;
