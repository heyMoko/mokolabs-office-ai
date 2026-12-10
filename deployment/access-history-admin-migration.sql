-- Apply after position-permission-migration.sql.
-- Adds an immutable audit trail for document ACL changes and safe admin role management.
begin;

create table if not exists public.office_document_access_history (
  id bigint generated always as identity primary key,
  document_id uuid not null,
  document_name text not null,
  actor_id uuid,
  actor_name text not null,
  actor_email text not null,
  changed_at timestamptz not null default now(),
  previous_access jsonb not null,
  current_access jsonb not null
);
create index if not exists office_document_access_history_changed_at_idx
  on public.office_document_access_history(changed_at desc);
alter table public.office_document_access_history enable row level security;
revoke all on public.office_document_access_history from public,anon,authenticated;
grant select,insert on public.office_document_access_history to service_role;
grant usage,select on sequence public.office_document_access_history_id_seq to service_role;

drop function if exists public.office_change_document(text,jsonb);
create or replace function public.office_change_document(p_action text,p_document jsonb,p_actor_id uuid default null)
returns uuid language plpgsql security invoker set search_path=pg_catalog,public as $$
declare
  doc_id uuid; scope text; targets jsonb; sections jsonb; item jsonb;
  target_id uuid; target_department_id uuid; department_name text; position_name text;
  target_text text; seen text[]:=array[]::text[];
  previous_access jsonb; current_access jsonb; document_name text;
  actor_name text; actor_email text;
begin
  if p_action not in ('add','access','delete') or jsonb_typeof(p_document)<>'object' then
    raise exception 'invalid document request' using errcode='22023';
  end if;
  if p_action='access' then
    select name,email into actor_name,actor_email from public.office_profiles
      where id=p_actor_id and role='admin' and active=true;
    if actor_name is null then raise exception 'admin_required' using errcode='42501'; end if;
  end if;
  if p_action<>'add' then
    begin doc_id:=(p_document->>'id')::uuid;
    exception when others then raise exception 'invalid document id' using errcode='22023'; end;
    if doc_id is null then raise exception 'invalid document id' using errcode='22023'; end if;
    perform 1 from public.office_documents where id=doc_id for update;
    if not found then raise exception 'document not found' using errcode='P0002'; end if;
  end if;
  if p_action='delete' then delete from public.office_documents where id=doc_id; return doc_id; end if;
  scope:=p_document->'visibility'->>'mode';
  targets:=p_document->'visibility'->'values';
  if scope is null or scope not in ('all','department','position','user') or jsonb_typeof(targets) is distinct from 'array' then
    raise exception 'invalid visibility' using errcode='22023';
  end if;
  if jsonb_array_length(targets)>200 or (scope='all' and jsonb_array_length(targets)<>0) or (scope<>'all' and jsonb_array_length(targets)=0) then
    raise exception 'invalid visibility targets' using errcode='22023';
  end if;
  if p_action='add' then
    sections:=p_document->'sections';
    if length(coalesce(p_document->>'name','')) not between 1 and 250 or jsonb_typeof(sections) is distinct from 'array' or jsonb_array_length(sections)<1 or jsonb_array_length(sections)>2000 then
      raise exception 'invalid document' using errcode='22023';
    end if;
    for item in select value from jsonb_array_elements(sections) loop
      if jsonb_typeof(item) is distinct from 'object' or jsonb_typeof(item->'text') is distinct from 'string' or length(item->>'text')>2000000 then
        raise exception 'invalid document section' using errcode='22023';
      end if;
    end loop;
    insert into public.office_documents(name,sections,visibility,empty_pages)
      values(p_document->>'name',sections,scope,p_document->'emptyPages') returning id into doc_id;
  else
    select jsonb_build_object('mode',d.visibility,'values',case
      when d.visibility='all' then '[]'::jsonb
      when d.visibility='department' then coalesce((select jsonb_agg(dep.name order by dep.name) from public.office_document_departments a join public.office_departments dep on dep.id=a.department_id where a.document_id=d.id),'[]'::jsonb)
      when d.visibility='position' then coalesce((select jsonb_agg(jsonb_build_object('department',dep.name,'position',pos.name) order by dep.name,pos.name) from public.office_document_positions a join public.office_departments dep on dep.id=a.department_id join public.office_positions pos on pos.id=a.position_id where a.document_id=d.id),'[]'::jsonb)
      else coalesce((select jsonb_agg(p.email order by p.email) from public.office_document_users a join public.office_profiles p on p.id=a.user_id where a.document_id=d.id),'[]'::jsonb)
    end),d.name into previous_access,document_name from public.office_documents d where d.id=doc_id;
    update public.office_documents set visibility=scope where id=doc_id;
    delete from public.office_document_departments where document_id=doc_id;
    delete from public.office_document_positions where document_id=doc_id;
    delete from public.office_document_users where document_id=doc_id;
  end if;
  for item in select value from jsonb_array_elements(targets) loop
    if scope in ('all','department','user') then
      if jsonb_typeof(item)<>'string' then raise exception 'invalid target' using errcode='22023'; end if;
      target_text:=item #>> '{}';
      if target_text=any(seen) then raise exception 'duplicate target' using errcode='22023'; end if;
      seen:=array_append(seen,target_text);
      if scope='department' then
        select id into target_id from public.office_departments where name=target_text;
        if target_id is null then raise exception 'unknown department' using errcode='22023'; end if;
        insert into public.office_document_departments(document_id,department_id) values(doc_id,target_id);
      elsif scope='user' then
        select id into target_id from public.office_profiles where email=target_text and role='employee';
        if target_id is null then raise exception 'unknown employee' using errcode='22023'; end if;
        insert into public.office_document_users(document_id,user_id) values(doc_id,target_id);
      end if;
    else
      if jsonb_typeof(item)<>'object' then raise exception 'invalid position target' using errcode='22023'; end if;
      department_name:=item->>'department'; position_name:=item->>'position';
      if department_name is null or position_name is null or length(trim(department_name)) not between 1 and 40 or length(trim(position_name)) not between 1 and 40 then
        raise exception 'invalid position target' using errcode='22023';
      end if;
      target_text:=jsonb_build_array(trim(department_name),trim(position_name))::text;
      if target_text=any(seen) then raise exception 'duplicate position target' using errcode='22023'; end if;
      seen:=array_append(seen,target_text);
      select id into target_department_id from public.office_departments where name=trim(department_name);
      if target_department_id is null then raise exception 'unknown department' using errcode='22023'; end if;
      select p.id into target_id from public.office_positions p where p.department_id=target_department_id and p.name=trim(position_name);
      if target_id is null then raise exception 'unknown position' using errcode='22023'; end if;
      insert into public.office_document_positions(document_id,department_id,position_id) values(doc_id,target_department_id,target_id);
    end if;
  end loop;
  if p_action='access' then
    select jsonb_build_object('mode',d.visibility,'values',case
      when d.visibility='all' then '[]'::jsonb
      when d.visibility='department' then coalesce((select jsonb_agg(dep.name order by dep.name) from public.office_document_departments a join public.office_departments dep on dep.id=a.department_id where a.document_id=d.id),'[]'::jsonb)
      when d.visibility='position' then coalesce((select jsonb_agg(jsonb_build_object('department',dep.name,'position',pos.name) order by dep.name,pos.name) from public.office_document_positions a join public.office_departments dep on dep.id=a.department_id join public.office_positions pos on pos.id=a.position_id where a.document_id=d.id),'[]'::jsonb)
      else coalesce((select jsonb_agg(p.email order by p.email) from public.office_document_users a join public.office_profiles p on p.id=a.user_id where a.document_id=d.id),'[]'::jsonb)
    end) into current_access from public.office_documents d where d.id=doc_id;
    if previous_access is distinct from current_access then
      insert into public.office_document_access_history(document_id,document_name,actor_id,actor_name,actor_email,previous_access,current_access)
        values(doc_id,document_name,p_actor_id,actor_name,actor_email,previous_access,current_access);
    end if;
  end if;
  return doc_id;
end $$;
revoke all on function public.office_change_document(text,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.office_change_document(text,jsonb,uuid) to service_role;

create or replace function public.office_set_user_role(p_actor_id uuid,p_email text,p_role text)
returns void language plpgsql security invoker set search_path=pg_catalog,public as $$
declare target_id uuid; admin_count integer;
begin
  if p_role is null or p_role not in ('admin','employee') or p_email is null then raise exception 'invalid_role' using errcode='22023'; end if;
  -- Lock all current administrators so concurrent demotions cannot remove the last admin.
  perform id from public.office_profiles where role='admin' for update;
  if not exists(select 1 from public.office_profiles where id=p_actor_id and role='admin' and active=true) then
    raise exception 'admin_required' using errcode='42501';
  end if;
  select id into target_id from public.office_profiles where lower(email)=lower(p_email) for update;
  if target_id is null then raise exception 'user_not_found' using errcode='P0002'; end if;
  if (select role from public.office_profiles where id=target_id)='admin' and p_role='employee' then
    select count(*) into admin_count from public.office_profiles where role='admin' and active=true;
    if admin_count<=1 then raise exception 'last_admin' using errcode='23514'; end if;
  end if;
  update public.office_profiles set role=p_role where id=target_id;
end $$;
revoke all on function public.office_set_user_role(uuid,text,text) from public,anon,authenticated;
grant execute on function public.office_set_user_role(uuid,text,text) to service_role;
commit;
