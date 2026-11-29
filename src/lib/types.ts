export type OptionKey = "A" | "B" | "C" | "D";
export type DifficultyLevel = "easy" | "moderate" | "hard";
export type DifficultyFilter = "all" | DifficultyLevel;

export interface TopicSummary {
  id: string;
  name: string;
  order: number;
  easy_count: number;
  moderate_count: number;
  hard_count: number;
  total_count: number;
  free_used_count: number;
  free_quota_limit: number;
}

export interface PracticeQuestion {
  id: string;
  question: string;
  options: Record<OptionKey, string>;
  difficulty: DifficultyLevel;
}

export interface AnswerReview {
  selected: OptionKey;
  is_correct: boolean;
  correct: OptionKey;
  explanation: string;
  option_notes: Partial<Record<OptionKey, string>>;
}

export class QuotaReachedError extends Error {
  readonly code = "QUOTA_REACHED";

  constructor(message = "You have used all 10 free questions for this topic.") {
    super(message);
    this.name = "QuotaReachedError";
  }
}
export interface PlanItem {
  id: string;
  name: string;
  description: string;
  amount_paise: number;
  duration_days: number;
  display_order: number;
}

export interface ActivePassSummary {
  id: string;
  plan_id: string;
  starts_at: string;
  expires_at: string;
  status: string;
  razorpay_payment_id: string;
}

export interface CurrentAffairsMonth {
  id: string;
  label: string;
  order: number;
  question_count: number;
  is_locked: boolean;
  is_latest: boolean;
}

export interface PracticeQuestion {
  id: string;
  question: string;
  options: Record<OptionKey, string>;
  difficulty: DifficultyLevel;
  source?: string;
  last_verified?: string;
}
export type ExamScopeType = "mixed" | "topic" | "month";

export interface ExamOptionsSummary {
  is_paid: boolean;
  default_question_count: number;
  default_duration_minutes: number;
  marks_per_correct: number;
  negative_marking_per_wrong: number;
  free_exam_used: boolean;
}

export interface StartExamResponse {
  session_id: string;
  started_at: string;
  deadline: string;
  duration_seconds: number;
  question_count: number;
}

export interface ExamQuestionItem {
  id: string;
  question: string;
  options: Record<OptionKey, string>;
  difficulty: DifficultyLevel;
  topic_id?: string;
  month_id?: string | null;
}

export interface ExamStateResponse {
  session_id: string;
  status: "in_progress" | "submitted" | "expired";
  started_at: string;
  deadline: string;
  server_now: string;
  duration_seconds: number;
  answers: Partial<Record<string, OptionKey>>;
  marked: Record<string, boolean>;
  questions: ExamQuestionItem[];
}

export interface ExamBreakdownItem {
  topic_id?: string;
  topic_name?: string;
  difficulty?: string;
  total: number;
  correct: number;
  wrong: number;
  unattempted: number;
}

export interface ExamReviewQuestion {
  number: number;
  question_id: string;
  topic_id: string;
  topic_name: string;
  difficulty: DifficultyLevel;
  question: string;
  options: Record<OptionKey, string>;
  selected: OptionKey | null;
  correct: OptionKey;
  outcome: "correct" | "wrong" | "unattempted";
  explanation: string;
  option_notes: Partial<Record<OptionKey, string>>;
  source?: string;
  last_verified?: string;
}

export interface ExamResultResponse {
  session_id: string;
  status: "in_progress" | "submitted" | "expired";
  started_at: string;
  submitted_at: string | null;
  score: number;
  correct_count: number;
  wrong_count: number;
  unattempted_count: number;
  total_questions: number;
  accuracy: number;
  by_topic: ExamBreakdownItem[];
  by_difficulty: ExamBreakdownItem[];
  review: ExamReviewQuestion[];
}