-- Apply only to an isolated test copy of Pujo Quest before owner-approved rollout.
begin;
create table ipgc.content_editors (
 user_id uuid primary key references auth.users(id) on delete cascade,
 role text not null check(role in ('editor','owner')),
 enabled boolean not null default true
);
create table ipgc.content_values (
 page text not null check(page in ('home','about','photography','welfare')),
 field text not null check(field in ('title','intro')),
 value text not null check(char_length(btrim(value)) between 1 and 2000),
 version bigint not null check(version > 0),
 primary key(page,field),
 check((page <> 'home' or field = 'intro') and (field <> 'title' or char_length(value)<=120))
);
create table ipgc.content_versions (
 page text not null, field text not null, version bigint not null,
 value text, actor uuid not null, action text not null check(action in ('publish','rollback')),
 created_at timestamptz not null default now(),
 primary key(page,field,version)
);
alter table ipgc.content_editors enable row level security;
alter table ipgc.content_values enable row level security;
alter table ipgc.content_versions enable row level security;
revoke all on ipgc.content_editors,ipgc.content_values,ipgc.content_versions from public,anon,authenticated;
-- Existing IPGC admin role and judging permissions are deliberately not reused.
create function ipgc.content_role() returns text
language sql stable security definer set search_path='' as $$
 select role from ipgc.content_editors where user_id=auth.uid() and enabled
$$;
revoke all on function ipgc.content_role() from public,anon,authenticated;

create function public.ipgc_content_read() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('page',page,'field',field,'value',value,'version',version)), '[]'::jsonb)
 from ipgc.content_values
$$;

create function public.ipgc_content_session() returns text
language plpgsql stable security definer set search_path='' as $$
declare r text;
begin
 r:=ipgc.content_role();
 if r is null then raise exception 'Content editor access required' using errcode='42501'; end if;
 return r;
end $$;

-- Explicit allowlist, transactional version check and immutable audit snapshot.
create function public.ipgc_content_write(p_page text,p_field text,p_value text,p_expected bigint,p_restore bigint default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r text; old_version bigint; new_version bigint; restored text; event text;
begin
 r:=public.ipgc_content_session();
 if p_page is null or p_field is null or p_page not in ('home','about','photography','welfare')
 or p_field not in ('intro','title') or (p_page='home' and p_field<>'intro') then
 raise exception 'Unsupported content field' using errcode='22023'; end if;
 if p_expected is null or p_expected<0 then raise exception 'Invalid version' using errcode='22023'; end if;
 -- Serialize first insert, updates and rollbacks for this field only.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('ipgc-content:'||p_page||':'||p_field));
 -- Audit versions remain monotonically increasing when reverting to defaults.
 select coalesce(max(version),0) into old_version from ipgc.content_versions where page=p_page and field=p_field;
 if old_version<>p_expected then raise exception 'Content changed; reload and review' using errcode='40001'; end if;
 event:='publish';
 if p_restore is not null then
   if r<>'owner' then raise exception 'Owner permission required' using errcode='42501'; end if;
   event:='rollback';
   if p_restore=0 then restored:=null;
   else
     select value into restored from ipgc.content_versions where page=p_page and field=p_field and version=p_restore;
     if not found then raise exception 'Version not found' using errcode='22023'; end if;
   end if;
 else
   restored:=btrim(p_value);
   if restored is null or char_length(restored) not between 1 and (case when p_field='title' then 120 else 2000 end) then
     raise exception 'Invalid content length' using errcode='22023'; end if;
 end if;
 new_version:=old_version+1;
 if restored is null then delete from ipgc.content_values where page=p_page and field=p_field;
 else insert into ipgc.content_values(page,field,value,version) values(p_page,p_field,restored,new_version)
 on conflict(page,field) do update set value=excluded.value,version=excluded.version; end if;
 insert into ipgc.content_versions(page,field,version,value,actor,action)
 values(p_page,p_field,new_version,restored,auth.uid(),event);
 return jsonb_build_object('page',p_page,'field',p_field,'value',restored,'version',new_version);
end $$;

create function public.ipgc_content_history() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 perform public.ipgc_content_session();
 return (select coalesce(jsonb_agg(jsonb_build_object('page',page,'field',field,'value',value,'version',version,'action',action,'created_at',created_at,'actor',case when ipgc.content_role()='owner' then actor else null end) order by version desc),'[]'::jsonb) from ipgc.content_versions);
end $$;

revoke all on function public.ipgc_content_read() from public,anon,authenticated;
revoke all on function public.ipgc_content_session() from public,anon,authenticated;
revoke all on function public.ipgc_content_write(text,text,text,bigint,bigint) from public,anon,authenticated;
revoke all on function public.ipgc_content_history() from public,anon,authenticated;
grant execute on function public.ipgc_content_read() to anon,authenticated;
grant execute on function public.ipgc_content_session(),public.ipgc_content_write(text,text,text,bigint,bigint),public.ipgc_content_history() to authenticated;
commit;
