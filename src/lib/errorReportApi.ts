import { supabase } from "./supabase";

export async function submitQuestionErrorReport(
  questionId: string,
  message: string
): Promise<void> {
  if (!supabase) {
    throw new Error("Supabase is not configured.");
  }

  const trimmed = message.trim();
  if (!trimmed) {
    throw new Error("Please describe the error before submitting.");
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    throw new Error("Please sign in with Google to submit an error report.");
  }

  const { error } = await supabase.from("error_reports").insert({
    question_id: questionId,
    user_id: user.id,
    message: trimmed,
  });

  if (error) {
    throw new Error(`Could not save error report: ${error.message}`);
  }
}