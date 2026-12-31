# QuranHub Background Intelligence reports

This directory is the single reporting destination for QBI. Reports are committed here and are visible through the repository's normal access.

- device-diagnostics/: privacy-minimised runtime health reports from installed apps.
- ai-code-reviews/: AI-assisted source review findings and recommendations.
- recurring-errors/: grouped recurring failures and trends.
- recommended-fixes/: proposed remediation plans awaiting validation.

QBI must not upload Quran text, translations, tafsir, hadith, user-entered content, personal identifiers, credentials, or full URLs. Runtime ingestion must pass through a server-side relay with payload validation, rate limiting, redaction and a repository-scoped write credential. No GitHub or Groq secret may be embedded in the Android app or browser JavaScript.

AI-generated changes are recommendations only. They must pass automated tests and human review before they are merged or delivered to users.
