-- Resolve classroom names within the workspace and reuse the room creation rules.
create or replace function public.import_room_v3(
  p_workspace uuid,
  p_classroom uuid,
  p_classroom_name text,
  p_preset uuid,
  p_preset_name text,
  p_questions jsonb
) returns text
language plpgsql security definer set search_path='' as $$
declare
  classroom_id uuid := p_classroom;
  classroom_name text := btrim(p_classroom_name);
begin
  perform private.require_workspace_host_v3(p_workspace);

  if p_preset is not null then
    if not exists (
      select 1 from private.presets_v3 where workspace_id = p_workspace and id = p_preset
    ) then
      raise exception 'Preset not found.';
    end if;
    raise exception 'This preset name is already used.';
  end if;

  if exists (
    select 1 from private.presets_v3
    where workspace_id = p_workspace and lower(btrim(name)) = lower(btrim(p_preset_name))
  ) then
    raise exception 'This preset name is already used.';
  end if;

  if classroom_id is null then
    if classroom_name is null or length(classroom_name) not between 1 and 80 then
      raise exception 'Enter a classroom name.';
    end if;

    -- The workspace/name unique index prevents duplicates in concurrent imports.
    insert into private.classrooms_v3(workspace_id, name)
    values (p_workspace, classroom_name)
    on conflict (workspace_id, lower(btrim(name))) do nothing
    returning id into classroom_id;

    if classroom_id is null then
      select id into classroom_id
      from private.classrooms_v3
      where workspace_id = p_workspace and lower(btrim(name)) = lower(classroom_name);
    end if;
  end if;

  return public.create_room_v3(p_workspace, classroom_id, null, p_preset, p_preset_name, p_questions);
end $$;

revoke all on function public.import_room_v3(uuid,uuid,text,uuid,text,jsonb) from public,anon;
grant execute on function public.import_room_v3(uuid,uuid,text,uuid,text,jsonb) to authenticated;
notify pgrst, 'reload schema';
