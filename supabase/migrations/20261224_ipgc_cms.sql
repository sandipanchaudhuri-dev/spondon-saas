-- Apply only to Pujo Quest (existing ipgc schema); non-destructive.
begin;
alter table ipgc.workshops add column if not exists workshop_end_date date;
alter table ipgc.workshops add column if not exists posters jsonb not null default '[]'::jsonb;
CREATE OR REPLACE FUNCTION public.ipgc_workshop_save(p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare w ipgc.workshops; uid uuid:=auth.uid(); rec_id uuid; requested_status text; next_status text; action_name text;
begin
 if uid is null or not exists(select 1 from ipgc.admin_users where user_id=uid) then raise exception 'Forbidden' using errcode='42501';end if;
 if nullif(trim(p_data->>'title'),'') is null or nullif(trim(p_data->>'slug'),'') is null then raise exception 'Workshop title and slug required';end if;
 if (p_data->>'slug') !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then raise exception 'Invalid slug';end if;
 requested_status:=coalesce(p_data->>'status','draft');
 if requested_status not in ('draft','published','archived') then raise exception 'Invalid status';end if;
 if requested_status='published' and (
 nullif(trim(p_data->>'description'),'') is null or nullif(trim(p_data->>'contact_phone'),'') is null
 or (nullif(trim(p_data->>'poster_url'),'') is null and nullif(trim(p_data->>'poster_path'),'') is null)
 or nullif(trim(p_data->>'workshop_date'),'') is null
 or nullif(trim(p_data->>'venue'),'') is null
 ) then raise exception 'Publishing requires description, date, venue, poster and contact phone';end if;
 rec_id:=case when coalesce(p_data->>'id','')='' then null else (p_data->>'id')::uuid end;
 if rec_id is not null then
  select * into w from ipgc.workshops where id=rec_id for update;
  if not found then raise exception 'Workshop not found';end if;
  action_name:=case when w.status<>requested_status then requested_status else 'updated' end;
 else action_name:='created';end if;
 insert into ipgc.workshops (id,slug,title,subtitle,description,workshop_number,workshop_date,start_time,venue,city,mentor,model_name,fee_inr,includes_lunch,contact_phone,secondary_phone,poster_url,poster_path,extraction_status,status,published_at,created_by,updated_by)
 values(coalesce(rec_id,gen_random_uuid()),p_data->>'slug',trim(p_data->>'title'),p_data->>'subtitle',p_data->>'description',p_data->>'workshop_number',
 nullif(p_data->>'workshop_date','')::date,p_data->>'start_time',p_data->>'venue',coalesce(nullif(p_data->>'city',''),'Kolkata'),p_data->>'mentor',p_data->>'model_name',
 nullif(p_data->>'fee_inr','')::numeric,coalesce((p_data->>'includes_lunch')::boolean,false),p_data->>'contact_phone',p_data->>'secondary_phone',p_data->>'poster_url',p_data->>'poster_path',
 coalesce(nullif(p_data->>'extraction_status',''),'manual'),requested_status,case when requested_status='published' then now() else null end,uid,uid)
 on conflict(id) do update set slug=excluded.slug,title=excluded.title,subtitle=excluded.subtitle,description=excluded.description,workshop_number=excluded.workshop_number,
 workshop_date=excluded.workshop_date,start_time=excluded.start_time,venue=excluded.venue,city=excluded.city,mentor=excluded.mentor,model_name=excluded.model_name,
 fee_inr=excluded.fee_inr,includes_lunch=excluded.includes_lunch,contact_phone=excluded.contact_phone,secondary_phone=excluded.secondary_phone,
 poster_url=excluded.poster_url,poster_path=excluded.poster_path,extraction_status=excluded.extraction_status,status=excluded.status,
 published_at=case when excluded.status='published' then coalesce(ipgc.workshops.published_at,now()) else null end,
 updated_by=uid,updated_at=now()
 returning * into w;
 if p_data ? 'workshop_end_date' then
   if nullif(p_data->>'workshop_end_date','')::date < w.workshop_date then raise exception 'End date precedes start date'; end if;
   update ipgc.workshops set workshop_end_date=nullif(p_data->>'workshop_end_date','')::date where id=w.id returning * into w;
 end if;
 if p_data ? 'posters' then
   if jsonb_typeof(p_data->'posters') <> 'array' or jsonb_array_length(p_data->'posters') > 60 then raise exception 'Invalid posters'; end if;
   update ipgc.workshops set posters=p_data->'posters' where id=w.id returning * into w;
 end if;
 insert into ipgc.workshop_publication_history(workshop_id,actor,action,snapshot) values(w.id,uid,action_name,to_jsonb(w));
 return to_jsonb(w);
end $function$
;
CREATE OR REPLACE FUNCTION public.ipgc_workshop_admin_list()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result jsonb;
begin
 if auth.uid() is null or not exists(select 1 from ipgc.admin_users where user_id=auth.uid()) then raise exception 'Forbidden' using errcode='42501';end if;
 select coalesce(jsonb_agg(to_jsonb(w) order by w.created_at desc),'[]'::jsonb) into result from ipgc.workshops w;
 return result;
end $function$
;
CREATE OR REPLACE FUNCTION public.ipgc_workshop_public_list()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select coalesce(jsonb_agg(to_jsonb(w) order by w.workshop_date nulls last,w.created_at desc),'[]'::jsonb)
 from (select id,slug,title,subtitle,description,workshop_number,workshop_date,start_time,venue,city,mentor,model_name,fee_inr,includes_lunch,contact_phone,secondary_phone,poster_url,poster_path,posters,workshop_end_date,published_at,created_at from ipgc.workshops where status='published') w
$function$
;
create table if not exists ipgc.cms_items (
 id uuid primary key default gen_random_uuid(),
 kind text not null check(kind in ('magazine','gallery','exhibition')),
 slug text not null check(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
 title text not null,
 description text not null default '',
 issue_number text not null default '',
 wardrobe text not null default '',
 models text not null default '',
 makeup text not null default '',
 credits text not null default '',
 start_date date, end_date date, venue text not null default '',
 media jsonb not null default '[]'::jsonb check(jsonb_typeof(media)='array'),
 status text not null default 'draft' check(status in ('draft','published','archived')),
 updated_at timestamptz not null default now(),
 unique(kind,slug)
);
alter table ipgc.cms_items enable row level security;
create or replace function public.ipgc_cms_list(p_kind text, p_admin boolean default false) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if p_admin and (auth.uid() is null or not exists(select 1 from ipgc.admin_users where user_id=auth.uid())) then raise exception 'Forbidden' using errcode='42501'; end if;
 return coalesce((select jsonb_agg(to_jsonb(c) order by updated_at desc) from ipgc.cms_items c where kind=p_kind and (p_admin or status='published')),'[]'::jsonb);
end $$;
create or replace function public.ipgc_cms_save(p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare c ipgc.cms_items; rec_id uuid; 
begin
 if auth.uid() is null or not exists(select 1 from ipgc.admin_users where user_id=auth.uid()) then raise exception 'Forbidden' using errcode='42501'; end if;
 rec_id:=nullif(p_data->>'id','')::uuid;
 if rec_id is not null and not exists(select 1 from ipgc.cms_items where id=rec_id and kind=p_data->>'kind') then raise exception 'Content item not found'; end if;
 if nullif(trim(p_data->>'title'),'') is null then raise exception 'Title required'; end if;
 if p_data->>'status'='published' and (jsonb_array_length(p_data->'media')=0 or nullif(trim(p_data->>'description'),'') is null or (p_data->>'kind'='magazine' and nullif(trim(p_data->>'issue_number'),'') is null) or (p_data->>'kind'='exhibition' and (nullif(p_data->>'start_date','') is null or nullif(trim(p_data->>'venue'),'') is null))) then raise exception 'Complete required content before publishing'; end if;
 insert into ipgc.cms_items(id,kind,slug,title,description,issue_number,wardrobe,models,makeup,credits,start_date,end_date,venue,media,status)
 values(coalesce(rec_id,gen_random_uuid()),p_data->>'kind',p_data->>'slug',p_data->>'title',coalesce(p_data->>'description',''),coalesce(p_data->>'issue_number',''),coalesce(p_data->>'wardrobe',''),coalesce(p_data->>'models',''),coalesce(p_data->>'makeup',''),coalesce(p_data->>'credits',''),nullif(p_data->>'start_date','')::date,nullif(p_data->>'end_date','')::date,coalesce(p_data->>'venue',''),p_data->'media',p_data->>'status')
 on conflict(id) do update set slug=excluded.slug,title=excluded.title,description=excluded.description,issue_number=excluded.issue_number,wardrobe=excluded.wardrobe,models=excluded.models,makeup=excluded.makeup,credits=excluded.credits,start_date=excluded.start_date,end_date=excluded.end_date,venue=excluded.venue,media=excluded.media,status=excluded.status,updated_at=now()
 returning * into c;
 return to_jsonb(c);
end $$;
revoke all on function public.ipgc_cms_list(text,boolean),public.ipgc_cms_save(jsonb) from public;
grant execute on function public.ipgc_cms_list(text,boolean) to anon,authenticated;
grant execute on function public.ipgc_cms_save(jsonb) to authenticated;
insert into ipgc.cms_items(kind,slug,title,description,issue_number,wardrobe,models,makeup,media,status) values
('magazine','issue-1','Debut Shoot','The debut fashion editorial of INCLUSÉA, featuring an exclusive wardrobe by Santanu Guha Thakurta — Kolkatanama.','Issue I','Santanu Guha Thakurta — Kolkatanama','Aditi Sarkar, Aheli Nath, Simran Chatterjee','Rashida Sultana','[{"src":"/brand/inclusea/issue-1/page-01.jpg","alt":"INCLUSÉA Issue I cover, Debut Shoot — full-length group portrait on a tree-lined path"},{"src":"/brand/inclusea/issue-1/page-02.jpg","alt":"INCLUSÉA Issue I, page 2 — a second full-length group portrait in the garden"},{"src":"/brand/inclusea/issue-1/page-03.jpg","alt":"INCLUSÉA Issue I, page 3 — a closer group portrait against green foliage"}]'::jsonb,'published') on conflict(kind,slug) do nothing;
commit;
