-- 030: the shopping assistant listens, and answers out loud.
--
-- Voice ordering (2026-12-15): a shopper speaks to the assistant in English,
-- Pidgin, Hausa, Yoruba or Igbo. The recording is turned into words by Spitch
-- (POST /api/assistant/voice), and the assistant's reply can be read back in
-- the shopper's language (POST /api/assistant/speak). Both are paid calls, so
-- each one is a row in the assistant's ledger, which is what the daily caps
-- count and what /admin/assistant reports from.
--
-- The ledger's task column only allowed the three original tasks, so this
-- widens its CHECK. As with every ledger row, nothing the shopper said is
-- stored: a voice row keeps the language and the length of the clip.
--
-- Additive (a wider check), so it is safe before the code. Apply it BEFORE the
-- voice code goes live: without it the ledger refuses voice rows, and voice
-- calls go uncounted by the per-person daily cap.
--
-- Re-runnable.

alter table public.ai_requests
  drop constraint if exists ai_requests_task_check;
alter table public.ai_requests
  add constraint ai_requests_task_check
  check (task in ('choose', 'list', 'gift_note', 'voice', 'speak'));
