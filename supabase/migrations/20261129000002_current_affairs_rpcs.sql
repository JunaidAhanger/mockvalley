-- 1. Returns active current affairs months ordered newest-first.
-- Paid users can access all active months; free users can only access the latest active month
-- (with counts reflecting is_free = true questions on that latest month).
create or replace function public.get_current_affairs_months()
returns table (
  id text,
  label text,
  "order" integer,
  question_count integer,
  is_locked boolean,
  is_latest boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_paid boolean := public.is_paid();
  v_latest_month_id text;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select m.id
    into v_latest_month_id
  from public.months m
  where m.active = true
  order by m.id desc, m."order" desc
  limit 1;

  return query
  select
    m.id,
    m.label,
    m."order",
    case
      when v_paid then count(q.id)::integer
      when m.id = v_latest_month_id then count(q.id) filter (where q.is_free = true)::integer
      else 0
    end as question_count,
    case
      when v_paid then false
      when m.id = v_latest_month_id then false
      else true
    end as is_locked,
    (m.id = v_latest_month_id) as is_latest
  from public.months m
  left join public.questions q
    on q.month_id = m.id
    and q.status = 'active'
  where m.active = true
  group by m.id, m.label, m."order"
  order by m.id desc, m."order" desc;
end;
$$;

-- 2. Returns ordered question IDs for a given month_id and difficulty filter.
-- Strictly scoped to q.month_id = p_month_id; unpaid users only access the latest active month
-- and only is_free = true questions.
create or replace function public.get_current_affairs_question_list(
  p_month_id text,
  p_difficulty text default 'all'
)
returns table (
  question_id text,
  total_count integer
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_paid boolean := public.is_paid();
  v_latest_month_id text;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_difficulty not in ('all', 'easy', 'moderate', 'hard') then
    raise exception 'Invalid difficulty filter: %', p_difficulty;
  end if;

  select m.id
    into v_latest_month_id
  from public.months m
  where m.active = true
  order by m.id desc, m."order" desc
  limit 1;

  if not v_paid and (v_latest_month_id is null or p_month_id <> v_latest_month_id) then
    raise exception 'LOCKED_MONTH: Paid pass required for this current affairs month';
  end if;

  return query
  select
    q.id as question_id,
    count(*) over ()::integer as total_count
  from public.questions q
  join public.months m on m.id = q.month_id
  where q.month_id = p_month_id
    and m.active = true
    and q.status = 'active'
    and (v_paid or (q.month_id = v_latest_month_id and q.is_free = true))
    and (p_difficulty = 'all' or q.difficulty = p_difficulty)
  order by q.id asc;
end;
$$;

-- 3. Update get_question() to include source and last_verified metadata for explanations,
-- while still omitting correct, explanation, and option_notes, and enforcing month/free access.
drop function if exists public.get_question(text);

create or replace function public.get_question(p_question_id text)
returns table (
  id text,
  question text,
  options jsonb,
  difficulty text,
  source text,
  last_verified date
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_paid boolean := public.is_paid();
  v_latest_month_id text;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select m.id
    into v_latest_month_id
  from public.months m
  where m.active = true
  order by m.id desc, m."order" desc
  limit 1;

  return query
  select
    q.id,
    q.question,
    q.options,
    q.difficulty,
    q.source,
    q.last_verified
  from public.questions q
  left join public.topics t on t.id = q.topic_id
  left join public.months m on m.id = q.month_id
  where q.id = p_question_id
    and q.status = 'active'
    and (q.topic_id is null or t.active = true)
    and (q.month_id is null or m.active = true)
    and (
      v_paid
      or (
        q.is_free = true
        and (q.month_id is null or q.month_id = v_latest_month_id)
      )
    );
end;
$$;

-- 4. Update submit_answer() so unpaid users cannot submit answers on locked/non-latest months.
create or replace function public.submit_answer(
  p_question_id text,
  p_selected text
)
returns table (
  is_correct boolean,
  correct text,
  explanation text,
  option_notes jsonb
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_paid boolean := public.is_paid();
  v_latest_month_id text;
  v_topic_id text;
  v_correct text;
  v_explanation text;
  v_option_notes jsonb;
  v_already_attempted boolean;
  v_distinct_attempted_in_topic integer;
  v_is_correct boolean;
begin
  if v_user_id is null then
    raise exception 'Authentication required to submit an answer';
  end if;

  if p_selected not in ('A', 'B', 'C', 'D') then
    raise exception 'Selected option must be A, B, C, or D';
  end if;

  select m.id
    into v_latest_month_id
  from public.months m
  where m.active = true
  order by m.id desc, m."order" desc
  limit 1;

  select q.topic_id, q.correct, q.explanation, q.option_notes
    into v_topic_id, v_correct, v_explanation, v_option_notes
  from public.questions q
  left join public.topics t on t.id = q.topic_id
  left join public.months m on m.id = q.month_id
  where q.id = p_question_id
    and q.status = 'active'
    and (q.topic_id is null or t.active = true)
    and (q.month_id is null or m.active = true)
    and (
      v_paid
      or (
        q.is_free = true
        and (q.month_id is null or q.month_id = v_latest_month_id)
      )
    );

  if not found then
    raise exception 'Question not found or requires a paid pass';
  end if;

  if not v_paid then
    select exists (
      select 1
      from public.question_attempts qa
      where qa.user_id = v_user_id
        and qa.question_id = p_question_id
    ) into v_already_attempted;

    if not v_already_attempted then
      select count(distinct qa.question_id)::integer
        into v_distinct_attempted_in_topic
      from public.question_attempts qa
      join public.questions q2 on q2.id = qa.question_id
      where qa.user_id = v_user_id
        and q2.topic_id = v_topic_id;

      if v_distinct_attempted_in_topic >= 10 then
        raise exception 'QUOTA_REACHED: Free limit of 10 distinct questions reached for this topic';
      end if;
    end if;
  end if;

  v_is_correct := (p_selected = v_correct);

  insert into public.profiles (id)
  values (v_user_id)
  on conflict (id) do nothing;

  insert into public.question_attempts (
    user_id,
    question_id,
    selected,
    is_correct,
    first_attempted_at,
    last_attempted_at
  )
  values (
    v_user_id,
    p_question_id,
    p_selected,
    v_is_correct,
    now(),
    now()
  )
  on conflict (user_id, question_id) do update
    set selected = excluded.selected,
        is_correct = excluded.is_correct,
        last_attempted_at = now();

  return query
  select
    v_is_correct,
    v_correct,
    v_explanation,
    v_option_notes;
end;
$$;

revoke all on function public.get_current_affairs_months() from public;
grant execute on function public.get_current_affairs_months() to authenticated;

revoke all on function public.get_current_affairs_question_list(text, text) from public;
grant execute on function public.get_current_affairs_question_list(text, text) to authenticated;

revoke all on function public.get_question(text) from public;
grant execute on function public.get_question(text) to authenticated;

revoke all on function public.submit_answer(text, text) from public;
grant execute on function public.submit_answer(text, text) to authenticated;