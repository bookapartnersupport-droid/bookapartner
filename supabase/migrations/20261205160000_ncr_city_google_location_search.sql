-- NCR city + Google Places coordinates for partner discovery.
alter table public.partner_applications
  add column if not exists location_lat double precision,
  add column if not exists location_lng double precision;
alter table public.partners
  add column if not exists location_lat double precision,
  add column if not exists location_lng double precision;

-- Backfill legacy applications from their previously captured area text.
-- Only unambiguous Delhi/Gurgaon/Noida entries are mapped. Other cities and
-- ambiguous NCR-only entries are explicitly held for manual location confirmation.
update public.partner_applications
set city = case
  when lower(coalesce(area,'')) ~ '(noida|greater noida|surajpur)' then 'Noida'
  when lower(coalesce(area,'')) ~ '(gurgaon|gurugram|millennium city centre|south city)' then 'Gurgaon'
  when lower(coalesce(area,'')) ~ '(delhi|new delhi|dwarka|najafgarh|pitampura|east delhi|west delhi|karol bagh|laxmi nagar|malviya nagar|nizamuddin|uttam nagar|burari|chanakyapuri|connaught|ashok nagar)' then 'Delhi'
  else 'Location confirmation required'
end
where lower(coalesce(city,'')) in ('gurgaon ncr','gurugram ncr')
  and (lower(coalesce(area,'')) ~ '(noida|greater noida|surajpur|gurgaon|gurugram|millennium city centre|delhi|new delhi|dwarka|najafgarh|pitampura|east delhi|west delhi|karol bagh|laxmi nagar|malviya nagar|nizamuddin|uttam nagar|burari|chanakyapuri|connaught|ashok nagar|south city)'
       or lower(coalesce(area,'')) in ('faridabad','ghaziabad','ncr'));
update public.partners p
set city=a.city,area=a.area
from public.partner_applications a
where p.application_id=a.id
  and lower(coalesce(p.city,'')) in ('gurgaon ncr','gurugram ncr');
update public.user_profiles u
set city=a.city,updated_at=now()
from public.partner_applications a
where a.user_id=u.id
  and lower(coalesce(u.city,'')) in ('gurgaon ncr','gurugram ncr');

-- Replace the old submit RPC with a version that persists the selected city and
-- Google Places coordinates. Existing applications are deliberately untouched.
drop function if exists public.bap_submit_partner_application(text,integer,text,text,text,text,text[],numeric,text,text,text,text,text,text,boolean,boolean);
create function public.bap_submit_partner_application(
  p_full_name text,p_age integer,p_gender text,p_mobile text,p_city text,p_area text,
  p_services text[],p_hourly_rate numeric,p_availability text,
  p_experience text default null,p_qualification text default null,
  p_profile_photo_path text default null,p_selfie_path text default null,
  p_proof_path text default null,p_terms_accepted boolean default false,
  p_safety_accepted boolean default false,p_location_lat double precision default null,
  p_location_lng double precision default null
) returns public.partner_applications
language plpgsql set search_path=public
as $$
declare v public.partner_applications;
begin
  if auth.uid() is null then raise exception 'unauthorized'; end if;
  if coalesce(trim(p_full_name),'')='' then raise exception 'full_name_required'; end if;
  if p_age is null or p_age<18 then raise exception 'partner_must_be_18_or_older'; end if;
  if coalesce(trim(p_mobile),'') !~ '^[0-9]{10}$' then raise exception 'valid_mobile_required'; end if;
  if lower(trim(coalesce(p_city,''))) not in ('gurgaon','gurugram','delhi','noida') then raise exception 'supported_city_required'; end if;
  if coalesce(trim(p_area),'')='' then raise exception 'service_address_required'; end if;
  if p_location_lat is null or p_location_lng is null
     or p_location_lat < -90 or p_location_lat > 90
     or p_location_lng < -180 or p_location_lng > 180 then
    raise exception 'google_service_location_required';
  end if;
  if coalesce(array_length(p_services,1),0)=0 then raise exception 'service_required'; end if;
  if p_hourly_rate is null or p_hourly_rate<=0 then raise exception 'valid_hourly_rate_required'; end if;
  if not coalesce(p_terms_accepted,false) or not coalesce(p_safety_accepted,false) then raise exception 'agreements_required'; end if;
  update public.user_profiles set full_name=trim(p_full_name),phone=trim(p_mobile),city=trim(p_city),role='partner',updated_at=now() where id=auth.uid();
  insert into public.partner_applications(
    user_id,full_name,age,gender,mobile,city,area,services,hourly_rate,availability,
    experience,qualification,profile_photo_path,selfie_path,proof_path,
    verification_status,verification_call_completed,terms_accepted,safety_accepted,
    location_lat,location_lng,updated_at
  ) values (
    auth.uid(),trim(p_full_name),p_age,trim(p_gender),trim(p_mobile),trim(p_city),trim(p_area),
    p_services,p_hourly_rate,trim(p_availability),p_experience,p_qualification,
    p_profile_photo_path,p_selfie_path,p_proof_path,'pending',false,true,true,
    p_location_lat,p_location_lng,now()
  ) returning * into v;
  return v;
end $$;
grant execute on function public.bap_submit_partner_application(text,integer,text,text,text,text,text[],numeric,text,text,text,text,text,text,boolean,boolean,double precision,double precision) to authenticated;

-- Preserve coordinates when an admin approves an application.
create or replace function public.bap_admin_review_partner_application(
  p_application_id uuid,p_status text,p_note text default null
) returns jsonb language plpgsql security definer set search_path=public
as $$
declare a public.partner_applications%rowtype; v_partner public.partners%rowtype;
begin
  if not public.is_admin() then raise exception 'Admin access required'; end if;
  if lower(p_status) not in ('approved','rejected') then raise exception 'Status must be approved or rejected'; end if;
  select * into a from public.partner_applications where id=p_application_id for update;
  if not found then raise exception 'Partner application not found'; end if;
  if lower(p_status)='approved' then
    if not a.terms_accepted or not a.safety_accepted then raise exception 'Required agreements are not accepted'; end if;
    if a.age<18 then raise exception 'Partner must be 18 or older'; end if;
    if a.location_lat is null or a.location_lng is null then
      raise exception 'Partner Google location coordinates are required before approval';
    end if;
    insert into public.partners(
      application_id,user_id,full_name,age,gender,city,area,services,hourly_rate,availability,
      experience,qualification,profile_photo_path,selfie_path,proof_path,verification_status,
      active,verified_by,verified_at,location_lat,location_lng
    ) values (
      a.id,a.user_id,a.full_name,a.age,a.gender,a.city,a.area,a.services,a.hourly_rate,a.availability,
      a.experience,a.qualification,a.profile_photo_path,a.selfie_path,a.proof_path,'approved',
      true,auth.uid(),now(),a.location_lat,a.location_lng
    ) on conflict(application_id) do update set
      user_id=excluded.user_id,full_name=excluded.full_name,age=excluded.age,gender=excluded.gender,
      city=excluded.city,area=excluded.area,services=excluded.services,hourly_rate=excluded.hourly_rate,
      availability=excluded.availability,experience=excluded.experience,qualification=excluded.qualification,
      profile_photo_path=excluded.profile_photo_path,selfie_path=excluded.selfie_path,proof_path=excluded.proof_path,
      verification_status='approved',active=true,verified_by=auth.uid(),verified_at=now(),
      location_lat=excluded.location_lat,location_lng=excluded.location_lng,updated_at=now()
    returning * into v_partner;
    update public.partner_applications set verification_status='approved',
      verification_notes=coalesce(nullif(trim(p_note),''),verification_notes),
      approved_at=coalesce(approved_at,now()),rejected_at=null,updated_at=now() where id=a.id;
  else
    update public.partner_applications set verification_status='rejected',
      verification_notes=coalesce(nullif(trim(p_note),''),verification_notes),
      rejected_at=now(),updated_at=now() where id=a.id;
    update public.partners set active=false,verification_status='rejected',updated_at=now() where application_id=a.id;
  end if;
  return jsonb_build_object('application_id',a.id,'status',lower(p_status),
    'partner_id',case when lower(p_status)='approved' then v_partner.id else null end);
end $$;

-- Customer search: use precise customer meeting coordinates to rank nearby
-- partners across the NCR boundary; if coordinates are unavailable, filter by city.
drop function if exists public.bap_search_available_partners(text,text,integer,integer,text,double precision,double precision);
drop function if exists public.bap_search_available_partners(text,text,integer,integer,text);
create function public.bap_search_available_partners(
  p_service text,p_gender text default null,p_min_age integer default null,
  p_max_age integer default null,p_city text default null,
  p_lat double precision default null,p_lng double precision default null
) returns table(
  id uuid,user_id uuid,full_name text,age integer,gender text,city text,area text,
  services text[],hourly_rate numeric,availability text,rating numeric,review_count integer,
  verification_status text,active boolean,profile_photo_path text
) language sql stable security definer set search_path=public
as $$
  with requested as (
    select coalesce(nullif(trim(p_city),''),(select u.city from public.user_profiles u where u.id=auth.uid())) as city
  ),
  eligible as (
    select p.*,
      6371*2*asin(sqrt(
        power(sin(radians(p.location_lat-p_lat)/2),2)+
        cos(radians(p_lat))*cos(radians(p.location_lat))*
        power(sin(radians(p.location_lng-p_lng)/2),2)
      )) as distance_km
    from public.partners p
    cross join requested r
    where auth.uid() is not null
      and p_lat is not null and p_lng is not null
      and p_lat between -90 and 90 and p_lng between -180 and 180
      and exists(select 1 from public.user_profiles u where u.id=auth.uid() and coalesce(u.role,'customer')='customer')
      and p.active=true and p.verification_status='approved'
      and p.location_lat is not null and p.location_lng is not null
      and p_service=any(p.services)
      and (p_gender is null or p.gender=p_gender)
      and (p_min_age is null or p.age>=p_min_age)
      and (p_max_age is null or p.age<=p_max_age)
      and lower(trim(coalesce(r.city,''))) in ('gurgaon','gurugram','gurgaon ncr','gurugram ncr','delhi','new delhi','noida','greater noida')
  )
  select e.id,e.user_id,e.full_name,e.age,e.gender,e.city,e.area,e.services,e.hourly_rate,
    e.availability,e.rating,e.review_count,e.verification_status,e.active,e.profile_photo_path
  from eligible e
  where e.distance_km<=30
  order by e.distance_km asc,e.rating desc nulls last,e.full_name asc;
$$;
grant execute on function public.bap_search_available_partners(text,text,integer,integer,text,double precision,double precision) to authenticated;
