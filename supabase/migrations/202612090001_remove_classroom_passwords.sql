-- Keep the old optional password arguments so existing clients can still call these RPCs.
create or replace function public.join_classroom_v3(p_classroom uuid,p_password text default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare c private.classrooms_v3;
begin
 if auth.uid() is null then raise exception 'Sign in required.'; end if;
 select * into c from private.classrooms_v3 where id=p_classroom;
 if c.id is null then raise exception 'Choose a classroom.'; end if;
 insert into private.classroom_access_v3 values(c.id,auth.uid(),'guest') on conflict(classroom_id,user_id) do update set role='guest';
 return jsonb_build_object('id',c.id,'name',c.name,'workspace_id',c.workspace_id,'workspace_name',(select name from private.workspace_v3 where id=c.workspace_id));
end $$;

create or replace function public.create_room_v3(p_workspace uuid,p_classroom uuid,p_classroom_name text,p_preset uuid,p_preset_name text,p_questions jsonb,p_classroom_password text default null) returns text language plpgsql security definer set search_path='' as $$
declare cid uuid:=p_classroom; pid uuid:=p_preset; rid text; internal_password text:=encode(extensions.gen_random_bytes(32),'hex');
begin
 perform private.require_workspace_host_v3(p_workspace);
 if cid is null then
  if p_classroom_name is null or length(trim(p_classroom_name)) not between 1 and 80 then raise exception 'Enter a classroom name.'; end if;
  begin
   insert into private.classrooms_v3(workspace_id,name) values(p_workspace,trim(p_classroom_name)) returning id into cid;
  exception when unique_violation then raise exception 'This classroom name is already used.'; end;
 end if;
 if not exists(select 1 from private.classrooms_v3 where id=cid and workspace_id=p_workspace) then raise exception 'Choose a classroom.'; end if;
 if pid is null then
  if p_preset_name is null or length(trim(p_preset_name)) not between 1 and 80 then raise exception 'Enter a preset name.'; end if;
  -- Reuse the validated V1 creation function so the JSON contract stays identical.
  rid:=public.create_room('forest',internal_password,p_questions);
  begin
   insert into private.presets_v3(workspace_id,name,questions) values(p_workspace,trim(p_preset_name),p_questions) returning id into pid;
  exception when unique_violation then raise exception 'This preset name is already used.'; end;
 else
  select questions into p_questions from private.presets_v3 where id=pid and workspace_id=p_workspace;
  if not found then raise exception 'Preset not found.'; end if;
  rid:=public.create_room('forest',internal_password,p_questions);
 end if;
 update private.rooms set type='v3' where id=rid;
 insert into private.games_v3(room_id,workspace_id,classroom_id,preset_id) values(rid,p_workspace,cid,pid);
 return rid;
end $$;

alter table private.classrooms_v3 drop column guest_password_hash;
notify pgrst, 'reload schema';
