-- 1. Seed exam configuration keys in app_settings (changeable without code).
insert into public.app_settings (key, value)
values
  ('exam_question_count', '30'::jsonb),
  ('exam_duration_minutes', '30'::jsonb),
  ('negative_marking_per_wrong', '0'::jsonb),
  ('marks_per_correct', '1'::jsonb)
on conflict (key) do nothing;

-- 2. Create exam_sessions table.
create table if not exists public.exam_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  started_at timestamptz not null default now(),
  duration_seconds integer not null check (duration_seconds > 0),
  question_ids text[] not null,
  answers jsonb not null default '{}'::jsonb,
  marked jsonb not null default '{}'::jsonb,
  status text not null default 'in_progress'
    check (status in ('in_progress', 'submitted', 'expired')),
  submitted_at timestamptz,
  score numeric(8, 2),
  correct_count integer,
  wrong_count integer,
  unattempted_count integer
);

create index if not exists idx_exam_sessions_user_status
  on public.exam_sessions (user_id, status, started_at desc);

alter table public.exam_sessions enable row level security;

-- Users can read only their own exam_sessions; mutations happen via server RPCs.
revoke insert, update, delete on table public.exam_sessions from anon, authenticated;

drop policy if exists "exam_sessions_select_own" on public.exam_sessions;
create policy "exam_sessions_select_own"
  on public.exam_sessions
  for select
  to authenticated
  using (auth.uid() = user_id);

-- Internal helper to grade and finalize an exam session using server time.
create or replace function public._finalize_exam_session(
  p_session_id uuid,
  p_force_status text default 'submitted'
)
returns public.exam_sessions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_session public.exam_sessions%rowtype;
  v_marks_correct numeric(8, 2) := 1;
  v_neg_per_wrong numeric(8, 2) := 0;
  v_qid text;
  v_selected text;
  v_correct text;
  v_correct_cnt integer := 0;
  v_wrong_cnt integer := 0;
  v_unattempted_cnt integer := 0;
  v_score numeric(8, 2) := 0;
  v_final_status text;
  v_now timestamptz := now();
begin
  select *
    into v_session
  from public.exam_sessions
  where id = p_session_id
  for update;

  if not found then
    raise exception 'Exam session not found';
  end if;

  if v_session.status in ('submitted', 'expired') then
    return v_session;
  end if;

  select coalesce((value::text)::numeric, 1)
    into v_marks_correct
  from public.app_settings
  where key = 'marks_per_correct';

  select coalesce((value::text)::numeric, 0)
    into v_neg_per_wrong
  from public.app_settings
  where key = 'negative_marking_per_wrong';

  -- Grade each question in the session's frozen question_ids list
  foreach v_qid in array v_session.question_ids loop
    v_selected := v_session.answers ->> v_qid;

    if v_selected is null or v_selected not in ('A', 'B', 'C', 'D') then
      v_unattempted_cnt := v_unattempted_cnt + 1;
    else
      select q.correct
        into v_correct
      from public.questions q
      where q.id = v_qid;

      if v_correct is not null and v_selected = v_correct then
        v_correct_cnt := v_correct_cnt + 1;
      else
        v_wrong_cnt := v_wrong_cnt + 1;
      end if;
    end if;
  end loop;

  v_score := (v_correct_cnt * v_marks_correct) - (v_wrong_cnt * abs(v_neg_per_wrong));

  if v_now > (v_session.started_at + make_interval(secs => v_session.duration_seconds)) then
    v_final_status := 'expired';
  else
    v_final_status := p_force_status;
  end if;

  update public.exam_sessions
  set status = v_final_status,
      submitted_at = coalesce(v_session.submitted_at, v_now),
      score = v_score,
      correct_count = v_correct_cnt,
      wrong_count = v_wrong_cnt,
      unattempted_count = v_unattempted_cnt
  where id = p_session_id
  returning * into v_session;

  return v_session;
end;
$$;

-- Helper to return active exam settings + remaining free mini-test eligibility for the caller.
create or replace function public.get_exam_options()
returns table (
  is_paid boolean,
  default_question_count integer,
  default_duration_minutes integer,
  marks_per_correct numeric(8, 2),
  negative_marking_per_wrong numeric(8, 2),
  free_exam_used boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_paid boolean := public.is_paid();
  v_q_count integer := 30;
  v_mins integer := 30;
  v_marks_ok numeric(8, 2) := 1;
  v_neg_wrong numeric(8, 2) := 0;
  v_free_used boolean := false;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select coalesce((value::text)::integer, 30) into v_q_count
  from public.app_settings where key = 'exam_question_count';

  select coalesce((value::text)::integer, 30) into v_mins
  from public.app_settings where key = 'exam_duration_minutes';

  select coalesce((value::text)::numeric, 1) into v_marks_ok
  from public.app_settings where key = 'marks_per_correct';

  select coalesce((value::text)::numeric, 0) into v_neg_wrong
  from public.app_settings where key = 'negative_marking_per_wrong';

  if not v_paid then
    select exists (
      select 1
      from public.exam_sessions
      where user_id = v_user_id
    ) into v_free_used;
  end if;

  return query
  select
    v_paid,
    case when v_paid then v_q_count else 10 end,
    case when v_paid then v_mins else 10 end,
    v_marks_ok,
    v_neg_wrong,
    v_free_used;
end;
$$;

-- 1. RPC: start_exam(p_config jsonb)
-- p_config supports:
--   scope_type: 'mixed' | 'topic' | 'month'
--   scope_id: text (required when scope_type is 'topic' or 'month')
--   difficulty: 'all' | 'easy' | 'moderate' | 'hard'
-- Paid users: unlimited exams using app_settings question count & duration.
-- Free users: ONE mini-test of up to 10 is_free questions.
create or replace function public.start_exam(p_config jsonb default '{}'::jsonb)
returns table (
  session_id uuid,
  started_at timestamptz,
  deadline timestamptz,
  duration_seconds integer,
  question_count integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_paid boolean := public.is_paid();
  v_scope_type text := coalesce(p_config ->> 'scope_type', 'mixed');
  v_scope_id text := nullif(trim(coalesce(p_config ->> 'scope_id', '')), '');
  v_difficulty text := coalesce(p_config ->> 'difficulty', 'all');
  v_target_count integer;
  v_duration_mins integer;
  v_duration_secs integer;
  v_existing_count integer;
  v_q_ids text[];
  v_now timestamptz := now();
  v_new_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required to start an exam';
  end if;

  if v_scope_type not in ('mixed', 'topic', 'month') then
    raise exception 'Invalid exam scope_type: %', v_scope_type;
  end if;

  if v_difficulty not in ('all', 'easy', 'moderate', 'hard') then
    raise exception 'Invalid difficulty: %', v_difficulty;
  end if;

  insert into public.profiles (id)
  values (v_user_id)
  on conflict (id) do nothing;

  if not v_paid then
    -- Free users can take only ONE mini-test of 10 questions from is_free questions.
    select count(*)::integer
      into v_existing_count
    from public.exam_sessions
    where user_id = v_user_id;

    if v_existing_count >= 1 then
      raise exception 'FREE_EXAM_USED: Free users can take only one mini-test. Upgrade for unlimited exams.';
    end if;

    v_target_count := 10;
    v_duration_mins := 10;
  else
    select coalesce((value::text)::integer, 30)
      into v_target_count
    from public.app_settings
    where key = 'exam_question_count';

    select coalesce((value::text)::integer, 30)
      into v_duration_mins
    from public.app_settings
    where key = 'exam_duration_minutes';
  end if;

  v_duration_secs := greatest(v_duration_mins, 1) * 60;

  -- Pick random active questions matching scope, difficulty, and entitlement
  select coalesce(array_agg(sub.id), '{}'::text[])
    into v_q_ids
  from (
    select q.id
    from public.questions q
    left join public.topics t on t.id = q.topic_id
    left join public.months m on m.id = q.month_id
    where q.status = 'active'
      and (q.topic_id is null or t.active = true)
      and (q.month_id is null or m.active = true)
      and (v_paid or q.is_free = true)
      and (v_difficulty = 'all' or q.difficulty = v_difficulty)
      and (
        v_scope_type = 'mixed'
        or (v_scope_type = 'topic' and q.topic_id = v_scope_id)
        or (v_scope_type = 'month' and q.month_id = v_scope_id)
      )
    order by random()
    limit v_target_count
  ) sub;

  if coalesce(array_length(v_q_ids, 1), 0) = 0 then
    raise exception 'No active questions matched your selected exam scope and difficulty.';
  end if;

  insert into public.exam_sessions (
    user_id,
    started_at,
    duration_seconds,
    question_ids,
    answers,
    marked,
    status
  )
  values (
    v_user_id,
    v_now,
    v_duration_secs,
    v_q_ids,
    '{}'::jsonb,
    '{}'::jsonb,
    'in_progress'
  )
  returning id into v_new_id;

  return query
  select
    v_new_id,
    v_now,
    v_now + make_interval(secs => v_duration_secs),
    v_duration_secs,
    array_length(v_q_ids, 1)::integer;
end;
$$;

-- 2. RPC: get_exam_state(p_session_id)
-- Auto-expires if past server deadline; returns questions (text + options + difficulty only,
-- never correct/explanation/option_notes), saved answers, marks, and server deadline.
create or replace function public.get_exam_state(p_session_id uuid)
returns table (
  session_id uuid,
  status text,
  started_at timestamptz,
  deadline timestamptz,
  server_now timestamptz,
  duration_seconds integer,
  answers jsonb,
  marked jsonb,
  questions jsonb
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_session public.exam_sessions%rowtype;
  v_deadline timestamptz;
  v_now timestamptz := now();
  v_questions_json jsonb;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select *
    into v_session
  from public.exam_sessions
  where id = p_session_id
    and user_id = v_user_id;

  if not found then
    raise exception 'Exam session not found';
  end if;

  v_deadline := v_session.started_at + make_interval(secs => v_session.duration_seconds);

  if v_session.status = 'in_progress' and v_now > v_deadline then
    v_session := public._finalize_exam_session(p_session_id, 'expired');
  end if;

  -- Return questions in the exact session order without correct answer, explanation, or notes
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', q.id,
        'question', q.question,
        'options', q.options,
        'difficulty', q.difficulty,
        'topic_id', q.topic_id,
        'month_id', q.month_id
      )
      order by idx.ordinality
    ),
    '[]'::jsonb
  )
  into v_questions_json
  from unnest(v_session.question_ids) with ordinality as idx(qid, ordinality)
  join public.questions q on q.id = idx.qid;

  return query
  select
    v_session.id,
    v_session.status,
    v_session.started_at,
    v_deadline,
    v_now,
    v_session.duration_seconds,
    v_session.answers,
    v_session.marked,
    v_questions_json;
end;
$$;

-- 3. RPC: save_exam_answer(p_session_id, p_question_id, p_selected)
-- Server time is authoritative: rejects late saves and auto-finalizes expired sessions.
-- Pass p_selected as null or '' to clear an answer.
create or replace function public.save_exam_answer(
  p_session_id uuid,
  p_question_id text,
  p_selected text
)
returns table (
  status text,
  answers jsonb,
  deadline timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_session public.exam_sessions%rowtype;
  v_deadline timestamptz;
  v_now timestamptz := now();
  v_updated_answers jsonb;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select *
    into v_session
  from public.exam_sessions
  where id = p_session_id
    and user_id = v_user_id
  for update;

  if not found then
    raise exception 'Exam session not found';
  end if;

  v_deadline := v_session.started_at + make_interval(secs => v_session.duration_seconds);

  if v_session.status <> 'in_progress' then
    raise exception 'Exam session is already closed (%).', v_session.status;
  end if;

  if v_now > v_deadline then
    perform public._finalize_exam_session(p_session_id, 'expired');
    raise exception 'DEADLINE_EXCEEDED: Exam time is up; answers were auto-submitted.';
  end if;

  if not (p_question_id = any(v_session.question_ids)) then
    raise exception 'Question does not belong to this exam session';
  end if;

  if p_selected is null or trim(p_selected) = '' then
    v_updated_answers := v_session.answers - p_question_id;
  elsif p_selected in ('A', 'B', 'C', 'D') then
    v_updated_answers := jsonb_set(
      coalesce(v_session.answers, '{}'::jsonb),
      array[p_question_id],
      to_jsonb(p_selected),
      true
    );
  else
    raise exception 'Invalid option selection: %', p_selected;
  end if;

  update public.exam_sessions
  set answers = v_updated_answers
  where id = p_session_id;

  return query
  select
    'in_progress'::text,
    v_updated_answers,
    v_deadline;
end;
$$;

-- 4. RPC: toggle_mark(p_session_id, p_question_id)
create or replace function public.toggle_mark(
  p_session_id uuid,
  p_question_id text
)
returns table (
  status text,
  marked jsonb,
  is_marked boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_session public.exam_sessions%rowtype;
  v_deadline timestamptz;
  v_now timestamptz := now();
  v_currently_marked boolean;
  v_next_marked boolean;
  v_updated_marked jsonb;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select *
    into v_session
  from public.exam_sessions
  where id = p_session_id
    and user_id = v_user_id
  for update;

  if not found then
    raise exception 'Exam session not found';
  end if;

  v_deadline := v_session.started_at + make_interval(secs => v_session.duration_seconds);

  if v_session.status <> 'in_progress' then
    raise exception 'Exam session is already closed (%).', v_session.status;
  end if;

  if v_now > v_deadline then
    perform public._finalize_exam_session(p_session_id, 'expired');
    raise exception 'DEADLINE_EXCEEDED: Exam time is up; session expired.';
  end if;

  if not (p_question_id = any(v_session.question_ids)) then
    raise exception 'Question does not belong to this exam session';
  end if;

  v_currently_marked := coalesce((v_session.marked ->> p_question_id)::boolean, false);
  v_next_marked := not v_currently_marked;

  v_updated_marked := jsonb_set(
    coalesce(v_session.marked, '{}'::jsonb),
    array[p_question_id],
    to_jsonb(v_next_marked),
    true
  );

  update public.exam_sessions
  set marked = v_updated_marked
  where id = p_session_id;

  return query
  select
    'in_progress'::text,
    v_updated_marked,
    v_next_marked;
end;
$$;

-- 5. RPC: submit_exam(p_session_id)
create or replace function public.submit_exam(p_session_id uuid)
returns table (
  session_id uuid,
  status text,
  submitted_at timestamptz,
  score numeric(8, 2),
  correct_count integer,
  wrong_count integer,
  unattempted_count integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_owner uuid;
  v_final public.exam_sessions%rowtype;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select user_id into v_owner
  from public.exam_sessions
  where id = p_session_id;

  if not found or v_owner <> v_user_id then
    raise exception 'Exam session not found';
  end if;

  v_final := public._finalize_exam_session(p_session_id, 'submitted');

  return query
  select
    v_final.id,
    v_final.status,
    v_final.submitted_at,
    v_final.score,
    v_final.correct_count,
    v_final.wrong_count,
    v_final.unattempted_count;
end;
$$;

-- 6. RPC: get_exam_result(p_session_id)
-- Auto-finalizes if past server deadline, then returns summary, breakdowns, and full review.
create or replace function public.get_exam_result(p_session_id uuid)
returns table (
  session_id uuid,
  status text,
  started_at timestamptz,
  submitted_at timestamptz,
  score numeric(8, 2),
  correct_count integer,
  wrong_count integer,
  unattempted_count integer,
  total_questions integer,
  accuracy numeric(5, 2),
  by_topic jsonb,
  by_difficulty jsonb,
  review jsonb
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_session public.exam_sessions%rowtype;
  v_deadline timestamptz;
  v_now timestamptz := now();
  v_total integer;
  v_attempted integer;
  v_accuracy numeric(5, 2) := 0;
  v_by_topic jsonb;
  v_by_difficulty jsonb;
  v_review jsonb;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select *
    into v_session
  from public.exam_sessions
  where id = p_session_id
    and user_id = v_user_id;

  if not found then
    raise exception 'Exam session not found';
  end if;

  v_deadline := v_session.started_at + make_interval(secs => v_session.duration_seconds);

  if v_session.status = 'in_progress' and v_now > v_deadline then
    v_session := public._finalize_exam_session(p_session_id, 'expired');
  elsif v_session.status = 'in_progress' then
    v_session := public._finalize_exam_session(p_session_id, 'submitted');
  end if;

  v_total := coalesce(array_length(v_session.question_ids, 1), 0);
  v_attempted := coalesce(v_session.correct_count, 0) + coalesce(v_session.wrong_count, 0);

  if v_attempted > 0 then
    v_accuracy := round((coalesce(v_session.correct_count, 0)::numeric / v_attempted::numeric) * 100, 2);
  end if;

  -- Per-question rows with evaluation
  with eval_rows as (
    select
      idx.ordinality as q_number,
      q.id as question_id,
      q.topic_id,
      coalesce(t.name, q.topic_id) as topic_name,
      q.difficulty,
      q.question,
      q.options,
      q.correct,
      q.explanation,
      q.option_notes,
      q.source,
      q.last_verified,
      nullif(trim(coalesce(v_session.answers ->> q.id, '')), '') as selected,
      case
        when nullif(trim(coalesce(v_session.answers ->> q.id, '')), '') is null then 'unattempted'
        when (v_session.answers ->> q.id) = q.correct then 'correct'
        else 'wrong'
      end as outcome
    from unnest(v_session.question_ids) with ordinality as idx(qid, ordinality)
    join public.questions q on q.id = idx.qid
    left join public.topics t on t.id = q.topic_id
  )
  select
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'topic_id', grp.topic_id,
            'topic_name', grp.topic_name,
            'total', grp.total,
            'correct', grp.correct,
            'wrong', grp.wrong,
            'unattempted', grp.unattempted
          )
          order by grp.topic_name
        )
        from (
          select
            topic_id,
            topic_name,
            count(*)::integer as total,
            count(*) filter (where outcome = 'correct')::integer as correct,
            count(*) filter (where outcome = 'wrong')::integer as wrong,
            count(*) filter (where outcome = 'unattempted')::integer as unattempted
          from eval_rows
          group by topic_id, topic_name
        ) grp
      ),
      '[]'::jsonb
    ),
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'difficulty', dgrp.difficulty,
            'total', dgrp.total,
            'correct', dgrp.correct,
            'wrong', dgrp.wrong,
            'unattempted', dgrp.unattempted
          )
        )
        from (
          select
            difficulty,
            count(*)::integer as total,
            count(*) filter (where outcome = 'correct')::integer as correct,
            count(*) filter (where outcome = 'wrong')::integer as wrong,
            count(*) filter (where outcome = 'unattempted')::integer as unattempted
          from eval_rows
          group by difficulty
        ) dgrp
      ),
      '[]'::jsonb
    ),
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'number', q_number,
            'question_id', question_id,
            'topic_id', topic_id,
            'topic_name', topic_name,
            'difficulty', difficulty,
            'question', question,
            'options', options,
            'selected', selected,
            'correct', correct,
            'outcome', outcome,
            'explanation', explanation,
            'option_notes', option_notes,
            'source', source,
            'last_verified', last_verified
          )
          order by q_number
        )
        from eval_rows
      ),
      '[]'::jsonb
    )
  into v_by_topic, v_by_difficulty, v_review;

  return query
  select
    v_session.id,
    v_session.status,
    v_session.started_at,
    v_session.submitted_at,
    v_session.score,
    v_session.correct_count,
    v_session.wrong_count,
    v_session.unattempted_count,
    v_total,
    v_accuracy,
    v_by_topic,
    v_by_difficulty,
    v_review;
end;
$$;

-- Helper to find an active in-progress exam session for the current user (for automatic resume).
create or replace function public.get_active_exam_session()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id
  from public.exam_sessions
  where user_id = auth.uid()
    and status = 'in_progress'
    and now() <= (started_at + make_interval(secs => duration_seconds))
  order by started_at desc
  limit 1;
$$;

revoke all on function public._finalize_exam_session(uuid, text) from public;
revoke all on function public._finalize_exam_session(uuid, text) from anon, authenticated;

revoke all on function public.get_exam_options() from public;
grant execute on function public.get_exam_options() to authenticated;

revoke all on function public.start_exam(jsonb) from public;
grant execute on function public.start_exam(jsonb) to authenticated;

revoke all on function public.get_exam_state(uuid) from public;
grant execute on function public.get_exam_state(uuid) to authenticated;

revoke all on function public.save_exam_answer(uuid, text, text) from public;
grant execute on function public.save_exam_answer(uuid, text, text) to authenticated;

revoke all on function public.toggle_mark(uuid, text) from public;
grant execute on function public.toggle_mark(uuid, text) to authenticated;

revoke all on function public.submit_exam(uuid) from public;
grant execute on function public.submit_exam(uuid) to authenticated;

revoke all on function public.get_exam_result(uuid) from public;
grant execute on function public.get_exam_result(uuid) to authenticated;

revoke all on function public.get_active_exam_session() from public;
grant execute on function public.get_active_exam_session() to authenticated;