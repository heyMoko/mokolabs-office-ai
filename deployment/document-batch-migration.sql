-- Batch imports and sample restoration are a single database transaction.
begin;
create or replace function public.office_batch_documents(p_action text,p_documents jsonb)
returns integer language plpgsql security invoker set search_path = pg_catalog, public as $$
declare item jsonb; total integer := 0;
begin
  if p_action not in ('add','reset') or jsonb_typeof(p_documents) is distinct from 'array' or jsonb_array_length(p_documents)>200 then raise exception 'invalid batch' using errcode='22023'; end if;
  if p_action='reset' then delete from public.office_documents where id is not null; end if;
  for item in select value from jsonb_array_elements(p_documents) loop
    perform public.office_change_document('add',item);
    total := total + 1;
  end loop;
  return total;
end $$;
revoke all on function public.office_batch_documents(text,jsonb) from public,anon,authenticated;
grant execute on function public.office_batch_documents(text,jsonb) to service_role;
commit;
