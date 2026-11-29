-- Daily summary of reported question errors (newest days first)
select
  date_trunc('day', er.created_at at time zone 'Asia/Kolkata')::date as report_date,
  count(*)::integer as total_reports,
  count(distinct er.question_id)::integer as unique_questions,
  count(distinct er.user_id)::integer as unique_users,
  string_agg(
    er.question_id || ': ' || replace(er.message, E'\n', ' '),
    ' | ' order by er.created_at desc
  ) as sample_notes
from public.error_reports er
group by 1
order by 1 desc;