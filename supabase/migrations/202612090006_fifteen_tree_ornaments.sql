-- Preserve the first five ornament IDs on already decorated trees.
alter table private.tree_ornaments
  drop constraint tree_ornaments_kind_check,
  add constraint tree_ornaments_kind_check check (kind between 0 and 14);

create or replace function public.decorate_tree_room(p_room text,p_slot integer,p_kind integer,p_message text) returns void
language plpgsql security definer set search_path='' as $$
declare room_phase text; is_host boolean; author_name text;
begin
  select phase into room_phase from private.tree_rooms where id=p_room for update;
  if room_phase is distinct from 'decorating' then raise exception 'The tree is closed.'; end if;
  select exists(select 1 from private.tree_hosts where room_id=p_room and user_id=auth.uid()) into is_host;
  if not is_host and not exists(select 1 from private.tree_guests where room_id=p_room and user_id=auth.uid()) then
    raise exception 'You cannot decorate this tree.';
  end if;
  if exists(select 1 from private.tree_ornaments where room_id=p_room and author_id=auth.uid()) then
    raise exception 'You already added an ornament.';
  end if;
  if is_host and 35-(select count(*) from private.tree_ornaments where room_id=p_room)<=private.pending_tree_guests(p_room) then
    raise exception 'The remaining spots are reserved for guests.';
  end if;
  if p_slot is null or p_slot not between 0 and 34 or p_kind is null or p_kind not between 0 and 14
    or p_message is null or not (p_message = any(private.tree_messages())) then
    raise exception 'Choose an ornament and a Christmas message.';
  end if;
  if is_host then
    select host_name into author_name from private.tree_rooms where id=p_room;
  else
    select name into author_name from private.tree_guests where room_id=p_room and user_id=auth.uid();
  end if;
  insert into private.tree_ornaments(room_id,slot,kind,name,message,author_id)
  values(p_room,p_slot,p_kind,author_name,p_message,auth.uid())
  on conflict (room_id,slot) do nothing;
  if not found then raise exception 'This spot was just taken.'; end if;
end $$;

notify pgrst,'reload schema';
