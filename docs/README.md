# MockValley

MockValley is a mobile-first Progressive Web App (PWA) built for JKSSB aspirants to practice English multiple-choice questions on Jammu & Kashmir General Knowledge (static GK and current affairs).

## Folder Map

- `data/topics.json` — Syllabus topics (data-driven; can be added or hidden)
- `data/months.json` — Current Affairs months starting June 2026
- `data/questions/*.json` — Question bank JSON files (`_template.json` is ignored by the validator)
- `docs/DATA_FORMAT.md` — Plain-English guide to JSON structure and difficulty rules
- `scripts/validate-data.ts` — Zod validator and coverage summary script
- `scripts/import.ts` — Validates JSON and upserts topics, months, and questions into Supabase
- `supabase/migrations/` — Database schema, Row Level Security policies, `is_paid()`, `plans` & pass helpers, practice/free-quota RPCs, Current Affairs RPCs, `exam_sessions` & `app_settings` exam config (`exam_question_count`, `exam_duration_minutes`, `negative_marking_per_wrong`, `marks_per_correct`), Exam Mode RPCs, and `error_reports`
- `supabase/functions/` — Edge Functions (`create_order` for server-priced Razorpay orders and `razorpay_webhook` for verified `payment.captured` pass activation/extension)
- `public/` — PWA icons and `offline.html` fallback page
- `src/components/` — Reusable UI components (`BottomNav.tsx`, `QuestionPaletteSheet.tsx`, `ReportErrorModal.tsx`, `LegalLinksRow.tsx`, `WelcomeModal.tsx`)
- `src/pages/` — App screens (`HomePage.tsx`, `LoginPage.tsx`, `PracticePage.tsx`, `CurrentAffairsPage.tsx`, `ExamPage.tsx`, `UpgradePage.tsx`, `MyPlanPage.tsx`, `ProfilePage.tsx`, `TermsPage.tsx`, `PrivacyPage.tsx`, `RefundPage.tsx`, `ContactPage.tsx`, `NotFoundPage.tsx`)
- `src/lib/` — Supabase client setup (`supabase.ts`), types (`types.ts`), practice/auth/CA helpers (`practiceApi.ts`), Razorpay checkout/pass helpers (`paymentsApi.ts`), exam helpers (`examApi.ts`), and error report helper (`errorReportApi.ts`)
- `src/vite-env.d.ts` — Vite client type declarations for `import.meta.env`

## Run Locally

1. Install dependencies:
   ```bash
   npm install