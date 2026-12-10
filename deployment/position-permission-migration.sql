-- Apply after document-migration.sql. Adds department + position document ACLs.
begin;
alter table public.office_documents drop constraint if exists office_documents_visibility_check;
alter table public.office_documents add constraint office_documents_visibility_check
  check (visibility in ('all', 'department', 'position', 'user'));

create table if not exists public.office_document_positions (
  document_id uuid not null references public.office_documents(id) on delete cascade,
  department_id uuid not null references public.office_departments(id) on delete restrict,
  position_id uuid not null,
  primary key (document_id, department_id, position_id),
  foreign key (position_id, department_id) references public.office_positions(id, department_id) on delete restrict
);
alter table public.office_document_positions enable row level security;
revoke all on public.office_document_positions from public, anon, authenticated;
grant select, insert, update, delete on public.office_document_positions to service_role;

create or replace function public.office_change_document(p_action text, p_document jsonb)
returns uuid language plpgsql security invoker set search_path = pg_catalog, public as $$
declare
  doc_id uuid; scope text; targets jsonb; sections jsonb; item jsonb;
  target_id uuid; target_department_id uuid; department_name text; position_name text;
  target_text text; seen text[] := array[]::text[];
begin
  if p_action not in ('add','access','delete') or jsonb_typeof(p_document) <> 'object' then
    raise exception 'invalid document request' using errcode = '22023';
  end if;
  if p_action <> 'add' then
    begin doc_id := (p_document->>'id')::uuid;
    exception when others then raise exception 'invalid document id' using errcode = '22023'; end;
    if doc_id is null then raise exception 'invalid document id' using errcode = '22023'; end if;
    perform 1 from public.office_documents where id=doc_id for update;
    if not found then raise exception 'document not found' using errcode = 'P0002'; end if;
  end if;
  if p_action='delete' then delete from public.office_documents where id=doc_id; return doc_id; end if;
  scope := p_document->'visibility'->>'mode';
  targets := p_document->'visibility'->'values';
  if scope is null or scope not in ('all','department','position','user') or jsonb_typeof(targets) is distinct from 'array' then
    raise exception 'invalid visibility' using errcode='22023';
  end if;
  if jsonb_array_length(targets)>200 or (scope='all' and jsonb_array_length(targets)<>0) or (scope<>'all' and jsonb_array_length(targets)=0) then
    raise exception 'invalid visibility targets' using errcode='22023';
  end if;
  if p_action='add' then
    sections := p_document->'sections';
    if length(coalesce(p_document->>'name','')) not between 1 and 250 or jsonb_typeof(sections) is distinct from 'array' or jsonb_array_length(sections)<1 or jsonb_array_length(sections)>2000 then
      raise exception 'invalid document' using errcode='22023';
    end if;
    for item in select value from jsonb_array_elements(sections) loop
      if jsonb_typeof(item) is distinct from 'object' or jsonb_typeof(item->'text') is distinct from 'string' or length(item->>'text')>2000000 then
        raise exception 'invalid document section' using errcode='22023';
      end if;
    end loop;
    insert into public.office_documents(name,sections,visibility,empty_pages) values(p_document->>'name',sections,scope,p_document->'emptyPages') returning id into doc_id;
  else
    update public.office_documents set visibility=scope where id=doc_id;
    delete from public.office_document_departments where document_id=doc_id;
    delete from public.office_document_positions where document_id=doc_id;
    delete from public.office_document_users where document_id=doc_id;
  end if;
  for item in select value from jsonb_array_elements(targets) loop
    if scope in ('all','department','user') then
      if jsonb_typeof(item) <> 'string' then raise exception 'invalid target' using errcode='22023'; end if;
      target_text := item #>> '{}';
      if target_text=any(seen) then raise exception 'duplicate target' using errcode='22023'; end if;
      seen := array_append(seen,target_text);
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
      if jsonb_typeof(item) <> 'object' then raise exception 'invalid position target' using errcode='22023'; end if;
      department_name := item->>'department'; position_name := item->>'position';
      if department_name is null or position_name is null or length(trim(department_name)) not between 1 and 40 or length(trim(position_name)) not between 1 and 40 then
        raise exception 'invalid position target' using errcode='22023';
      end if;
      target_text := jsonb_build_array(trim(department_name),trim(position_name))::text;
      if target_text=any(seen) then raise exception 'duplicate position target' using errcode='22023'; end if;
      seen := array_append(seen,target_text);
      select id into target_department_id from public.office_departments where name=trim(department_name);
      if target_department_id is null then raise exception 'unknown department' using errcode='22023'; end if;
      select p.id into target_id from public.office_positions p where p.department_id=target_department_id and p.name=trim(position_name);
      if target_id is null then raise exception 'unknown position' using errcode='22023'; end if;
      insert into public.office_document_positions(document_id,department_id,position_id) values(doc_id,target_department_id,target_id);
    end if;
  end loop;
  return doc_id;
end $$;
revoke all on function public.office_change_document(text,jsonb) from public,anon,authenticated;
grant execute on function public.office_change_document(text,jsonb) to service_role;
commit;
