-- Start session: must tie to a project; checklist required for 'work'
create or replace function public.start_session(
  p_project uuid,
  p_milestone uuid,
  p_checklist uuid,
  p_kind text
) returns uuid
language plpgsql security definer as $$
declare
  v_id uuid := gen_random_uuid();
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'Not authenticated';
  end if;

  if p_kind not in ('work','break') then
    raise exception 'Invalid kind';
  end if;

  if p_kind = 'work' and p_checklist is null then
    raise exception 'Work sessions require checklist_id';
  end if;

  -- Close any dangling open sessions for this user (defensive)
  update focus_sessions
    set ended_at = now(),
        duration_minutes = greatest(1, extract(epoch from (now() - started_at))/60::int)
  where user_id = v_user and ended_at is null;

  insert into focus_sessions(id, user_id, project_id, milestone_id, checklist_item_id, kind, started_at, source)
  values (v_id, v_user, p_project, p_milestone, p_checklist, p_kind, now(), 'app');

  return v_id;
end;
$$;

-- End active (or explicit) session
create or replace function public.end_session(p_session_id uuid default null)
returns table(id uuid, duration_minutes int) language plpgsql security definer as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'Not authenticated';
  end if;

  update focus_sessions fs
     set ended_at = now(),
         duration_minutes = greatest(1, extract(epoch from (now() - started_at))/60::int)
   where fs.user_id = v_user
     and (p_session_id is null and fs.ended_at is null or fs.id = p_session_id)
  returning fs.id, fs.duration_minutes into id, duration_minutes;

  return next;
end;
$$;

-- Minutes focused today (local-day aware by user timezone if provided)
create or replace function public.today_focus_minutes()
returns int language sql security definer as $$
  select coalesce(sum(duration_minutes),0)
  from focus_sessions
  where user_id = auth.uid()
    and kind='work'
    and ended_at::date = (current_date);
$$;