begin;

create or replace function public.trainer_backup_health()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select pg_catalog.to_regclass('storage.objects') is not null;
$$;

revoke all on function public.trainer_backup_health() from public, anon, authenticated;
grant execute on function public.trainer_backup_health() to anon;

commit;
