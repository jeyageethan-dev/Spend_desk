-- QA-only delivery preferences; safe defaults, no ledger or connection changes.
alter table private.spenddesk_qa_delivery
  add column if not exists telegram_amounts boolean not null default false,
  add column if not exists telegram_language text not null default 'English' check (telegram_language in ('English','தமிழ்'));
