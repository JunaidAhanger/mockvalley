import { supabase } from "./supabase";
import type {
  DifficultyFilter,
  ExamOptionsSummary,
  ExamResultResponse,
  ExamScopeType,
  ExamStateResponse,
  OptionKey,
  StartExamResponse,
} from "./types";

export async function fetchExamOptions(): Promise<ExamOptionsSummary> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data, error } = await supabase.rpc("get_exam_options");
  if (error) throw new Error(`Could not load exam settings: ${error.message}`);
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new Error("Exam options unavailable.");
  return row as ExamOptionsSummary;
}

export async function findActiveExamSessionId(): Promise<string | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("get_active_exam_session");
  if (error) throw new Error(`Could not check active exam: ${error.message}`);
  return (data as string | null) ?? null;
}

export async function startExamSession(config: {
  scope_type: ExamScopeType;
  scope_id: string | null;
  difficulty: DifficultyFilter;
}): Promise<StartExamResponse> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data, error } = await supabase.rpc("start_exam", {
    p_config: config,
  });
  if (error) throw new Error(error.message || "Could not start exam.");
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.session_id) throw new Error("Invalid exam session response.");
  return row as StartExamResponse;
}

export async function fetchExamState(sessionId: string): Promise<ExamStateResponse> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data, error } = await supabase.rpc("get_exam_state", {
    p_session_id: sessionId,
  });
  if (error) throw new Error(`Could not load exam session: ${error.message}`);
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new Error("Exam session not found.");
  return {
    ...row,
    answers: (row.answers ?? {}) as Partial<Record<string, OptionKey>>,
    marked: (row.marked ?? {}) as Record<string, boolean>,
    questions: (row.questions ?? []) as ExamStateResponse["questions"],
  } as ExamStateResponse;
}

export async function saveExamAnswer(
  sessionId: string,
  questionId: string,
  selected: OptionKey | null
): Promise<{ status: string; answers: Partial<Record<string, OptionKey>>; deadline: string }> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data, error } = await supabase.rpc("save_exam_answer", {
    p_session_id: sessionId,
    p_question_id: questionId,
    p_selected: selected,
  });
  if (error) throw new Error(error.message || "Could not save answer.");
  const row = Array.isArray(data) ? data[0] : data;
  return {
    status: row.status,
    answers: (row.answers ?? {}) as Partial<Record<string, OptionKey>>,
    deadline: row.deadline,
  };
}

export async function toggleExamMark(
  sessionId: string,
  questionId: string
): Promise<{ status: string; marked: Record<string, boolean>; is_marked: boolean }> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data, error } = await supabase.rpc("toggle_mark", {
    p_session_id: sessionId,
    p_question_id: questionId,
  });
  if (error) throw new Error(error.message || "Could not update review mark.");
  const row = Array.isArray(data) ? data[0] : data;
  return {
    status: row.status,
    marked: (row.marked ?? {}) as Record<string, boolean>,
    is_marked: Boolean(row.is_marked),
  };
}

export async function submitExamSession(sessionId: string): Promise<void> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { error } = await supabase.rpc("submit_exam", {
    p_session_id: sessionId,
  });
  if (error) throw new Error(error.message || "Could not submit exam.");
}

export async function fetchExamResult(sessionId: string): Promise<ExamResultResponse> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data, error } = await supabase.rpc("get_exam_result", {
    p_session_id: sessionId,
  });
  if (error) throw new Error(`Could not load exam result: ${error.message}`);
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new Error("Exam result unavailable.");
  return {
    ...row,
    by_topic: (row.by_topic ?? []) as ExamResultResponse["by_topic"],
    by_difficulty: (row.by_difficulty ?? []) as ExamResultResponse["by_difficulty"],
    review: (row.review ?? []) as ExamResultResponse["review"],
  } as ExamResultResponse;
}