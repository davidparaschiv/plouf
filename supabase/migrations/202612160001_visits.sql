create table private.visits (
  id smallint primary key check (id = 1),
  count bigint not null default 0 check (count >= 0)
);

insert into private.visits (id) values (1);

create function public.increment_visit() returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- UPDATE locks the counter row until the transaction ends.
  update private.visits set count = count + 1 where id = 1;
  if not found then
    raise exception 'Visit counter row is missing.';
  end if;
end;
$$;

revoke all on function public.increment_visit() from public, anon, authenticated;
grant execute on function public.increment_visit() to service_role;

notify pgrst, 'reload schema';
