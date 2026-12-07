-- Run after schema.sql. All document changes and permissions commit together.
begin;
alter table public.office_documents add column if not exists empty_pages jsonb;
create or replace function public.office_change_document(p_action text, p_document jsonb)
returns uuid language plpgsql security invoker set search_path = pg_catalog, public as $$
declare
  doc_id uuid; scope text; targets jsonb; sections jsonb; item jsonb; target_id uuid;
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
  if scope is null or scope not in ('all','department','user') or jsonb_typeof(targets) is distinct from 'array' then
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
    delete from public.office_document_users where document_id=doc_id;
  end if;
  for item in select value from jsonb_array_elements(targets) loop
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
  end loop;
  return doc_id;
end $$;
revoke all on function public.office_change_document(text,jsonb) from public,anon,authenticated;
grant execute on function public.office_change_document(text,jsonb) to service_role;
commit;
