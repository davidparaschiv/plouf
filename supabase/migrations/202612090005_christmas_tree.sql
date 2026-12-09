create table private.tree_rooms (
  id text primary key,
  host_password_hash text not null,
  host_name text not null check (length(host_name) between 1 and 32),
  star jsonb,
  phase text not null default 'waiting' check (phase in ('waiting','decorating','finished'))
);
create table private.tree_hosts (
  room_id text references private.tree_rooms on delete cascade,
  user_id uuid not null,
  primary key (room_id,user_id)
);
create table private.tree_guests (
  room_id text references private.tree_rooms on delete cascade,
  user_id uuid not null,
  character integer not null,
  name text not null check (length(name) between 1 and 32),
  primary key (room_id,user_id)
);
create table private.tree_ornaments (
  room_id text references private.tree_rooms on delete cascade,
  slot integer check (slot between 0 and 34),
  kind integer not null check (kind between 0 and 4),
  name text not null check (length(name) between 1 and 32),
  message text not null check (length(message) between 1 and 240),
  author_id uuid not null,
  primary key (room_id,slot),
  unique (room_id,author_id)
);

create function private.tree_messages() returns text[]
language sql immutable set search_path='' as $$
  select array[
    'Que Noël illumine tous vos cœurs !',
    'Des rires et des étoiles partout !',
    'Un joyeux Noël plein de magie !',
    'Des flocons et du chocolat chaud !',
    'Que la fête commence en famille !',
    'Que vos rêves brillent ce soir !',
    'Un Noël joyeux sous les étoiles !',
    'Que chaque sourire réchauffe les cœurs !',
    'Plein de joie au pied du sapin !',
    'Que la neige danse autour du sapin !'
  ];
$$;
revoke all on function private.tree_messages() from public,anon,authenticated;

create function public.create_tree_room(p_password text,p_name text) returns text
language plpgsql security definer set search_path='' as $$
declare room_id text; next_code bigint;
begin
  if auth.uid() is null then raise exception 'Sign in required.'; end if;
  if p_password is null or length(p_password)<4 or btrim(p_password)='' then
    raise exception 'Use at least four password characters.';
  end if;
  if p_name is null or length(btrim(p_name)) not between 1 and 32 then
    raise exception 'Use a name between 1 and 32 characters.';
  end if;
  update private.room_counter set next_id=next_id+1 where singleton returning next_id-1 into next_code;
  room_id:='PID-'||next_code;
  insert into private.tree_rooms(id,host_password_hash,host_name) values(room_id,private.hash_password(p_password),btrim(p_name));
  insert into private.tree_hosts values(room_id,auth.uid());
  return room_id;
end $$;

create function public.unlock_tree_room(p_room text,p_password text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Sign in required.'; end if;
  if not exists (
    select 1 from private.tree_rooms where id=p_room and private.password_matches(p_password,host_password_hash)
  ) then raise exception 'Room or password is incorrect.'; end if;
  if exists(select 1 from private.tree_guests where room_id=p_room and user_id=auth.uid()) then
    raise exception 'This browser is already a guest. Use another browser to host.';
  end if;
  insert into private.tree_hosts values(p_room,auth.uid()) on conflict do nothing;
end $$;

create function public.join_tree_room(p_room text,p_character integer,p_name text) returns void
language plpgsql security definer set search_path='' as $$
declare room_phase text;
begin
  if auth.uid() is null then raise exception 'Sign in required.'; end if;
  select phase into room_phase from private.tree_rooms where id=p_room for update;
  if not found then raise exception 'Room not found.'; end if;
  if exists(select 1 from private.tree_guests where room_id=p_room and user_id=auth.uid()) then return; end if;
  if exists(select 1 from private.tree_hosts where room_id=p_room and user_id=auth.uid()) then
    raise exception 'Hosts cannot play. Use a separate browser for a guest.';
  end if;
  if room_phase<>'waiting' then raise exception 'This room is not accepting guests.'; end if;
  if (select count(*) from private.tree_guests where room_id=p_room)>=35 then
    raise exception 'The tree room is full.';
  end if;
  if not exists(select 1 from private.character_catalog where id=p_character and theme='christmas' and room_type='v1') then
    raise exception 'Choose a character from this room’s theme.';
  end if;
  if p_name is null or length(btrim(p_name)) not between 1 and 32 then
    raise exception 'Use a name between 1 and 32 characters.';
  end if;
  insert into private.tree_guests(room_id,user_id,character,name) values(p_room,auth.uid(),p_character,btrim(p_name));
end $$;

create function private.pending_tree_guests(p_room text) returns bigint
language sql stable set search_path='' as $$
  select count(*) from private.tree_guests g
  where g.room_id=p_room and not exists(
    select 1 from private.tree_ornaments o where o.room_id=g.room_id and o.author_id=g.user_id
  );
$$;
revoke all on function private.pending_tree_guests(text) from public,anon,authenticated;

create function public.tree_room_snapshot(p_room text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare snapshot jsonb;
begin
  select jsonb_build_object(
    'phase',r.phase,'star',r.star,'messages',private.tree_messages(),
    'done_count',(select count(*) from private.tree_guests where room_id=r.id)-private.pending_tree_guests(r.id),
    'host',h.user_id is not null,
    'done',exists(select 1 from private.tree_ornaments where room_id=r.id and author_id=auth.uid()),
    'ready',private.pending_tree_guests(r.id)=0,
    'members',coalesce((select jsonb_agg(character order by user_id) from private.tree_guests where room_id=r.id),'[]'::jsonb),
    'ornaments',coalesce((select jsonb_agg(jsonb_build_object('slot',slot,'kind',kind,'name',name,'message',message) order by slot) from private.tree_ornaments where room_id=r.id),'[]'::jsonb)
  ) into snapshot
  from private.tree_rooms r
  left join private.tree_hosts h on h.room_id=r.id and h.user_id=auth.uid()
  left join private.tree_guests g on g.room_id=r.id and g.user_id=auth.uid()
  where r.id=p_room and (h.user_id is not null or g.user_id is not null);
  if snapshot is null then raise exception 'Join this room first.'; end if;
  return snapshot;
end $$;

create function public.decorate_tree_room(p_room text,p_slot integer,p_kind integer,p_message text) returns void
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
  if p_slot is null or p_slot not between 0 and 34 or p_kind is null or p_kind not between 0 and 4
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

create function public.control_tree_room(p_room text,p_action text,p_message text default null) returns void
language plpgsql security definer set search_path='' as $$
declare room_phase text; is_host boolean; author_name text;
begin
  select phase into room_phase from private.tree_rooms where id=p_room for update;
  if not found then raise exception 'Room not found.'; end if;
  select exists(select 1 from private.tree_hosts where room_id=p_room and user_id=auth.uid()) into is_host;
  if p_action='start' and is_host and room_phase='waiting' then
    update private.tree_rooms set phase='decorating' where id=p_room;
  elsif p_action='star' and is_host and room_phase='decorating' then
    if private.pending_tree_guests(p_room)>0 then
      raise exception 'Wait until every guest is done.';
    end if;
    if p_message is null or not (p_message = any(private.tree_messages())) then
      raise exception 'Choose a Christmas message.';
    end if;
    update private.tree_rooms
    set phase='finished',star=jsonb_build_object('name',host_name,'message',p_message)
    where id=p_room;
  else
    raise exception 'Invalid action.';
  end if;
end $$;

-- Use the same ID space and link discovery as the other rooms.
create or replace function public.room_info(p_room text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r private.rooms; tree_phase text; existing_member boolean;
begin
  if auth.uid() is null then raise exception 'Sign in required.'; end if;
  select * into r from private.rooms where id=p_room;
  if found then
    select exists(select 1 from private.members where room_id=p_room and user_id=auth.uid()) into existing_member;
    return jsonb_build_object('theme',r.theme,'type',r.type,'can_join',(r.started and not r.playing) or existing_member);
  end if;
  select phase into tree_phase from private.tree_rooms where id=p_room;
  if not found then raise exception 'Room not found.'; end if;
  return jsonb_build_object('theme','christmas','type','tree','can_join',tree_phase='waiting' or
    exists(select 1 from private.tree_guests where room_id=p_room and user_id=auth.uid()));
end $$;

revoke all on function public.create_tree_room(text,text),public.unlock_tree_room(text,text),public.join_tree_room(text,integer,text),
  public.tree_room_snapshot(text),public.decorate_tree_room(text,integer,integer,text),public.control_tree_room(text,text,text) from public,anon;
grant execute on function public.create_tree_room(text,text),public.unlock_tree_room(text,text),public.join_tree_room(text,integer,text),
  public.tree_room_snapshot(text),public.decorate_tree_room(text,integer,integer,text),public.control_tree_room(text,text,text) to authenticated;
notify pgrst,'reload schema';
