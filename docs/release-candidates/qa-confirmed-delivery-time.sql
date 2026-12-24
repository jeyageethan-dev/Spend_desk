-- QA-only confirmed delivery metadata; old timestamps are intentionally unknown.
alter table private.spenddesk_qa_delivery add column if not exists confirmed_at timestamptz;
