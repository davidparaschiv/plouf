alter table private.tree_rooms add column title text check (length(title) between 1 and 60);

create function public.create_tree_room(p_password text,p_name text,p_title text) returns text
language plpgsql security definer set search_path='' as $$
declare
  room_id text;
  room_title text := regexp_replace(p_title,'^[[:space:]]+|[[:space:]]+$','','g');
begin
  if room_title is null or length(room_title) not between 1 and 60 then
    raise exception 'Use a title between 1 and 60 characters.';
  end if;
  room_id:=public.create_tree_room(p_password,p_name);
  update private.tree_rooms set title=room_title where id=room_id;
  return room_id;
end $$;
revoke all on function public.create_tree_room(text,text,text) from public,anon;
grant execute on function public.create_tree_room(text,text,text) to authenticated;

create or replace function public.tree_room_snapshot(p_room text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare snapshot jsonb;
begin
  select jsonb_build_object(
    'title',r.title,'phase',r.phase,'star',r.star,'messages',private.tree_messages(),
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

notify pgrst, 'reload schema';
