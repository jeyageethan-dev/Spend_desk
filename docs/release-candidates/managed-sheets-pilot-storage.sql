begin;

alter table private.spenddesk_qa_delivery
  drop constraint spenddesk_qa_delivery_kind_check,
  add constraint spenddesk_qa_delivery_kind_check
    check (kind in ('sheets', 'drive', 'telegram', 'managed_sheets_pilot'));

alter table private.spenddesk_qa_delivery_events
  drop constraint spenddesk_qa_delivery_events_kind_check,
  add constraint spenddesk_qa_delivery_events_kind_check
    check (kind in ('sheet_sync', 'reminder', 'backup_success', 'backup_failure', 'managed_sheet_pilot_sync'));

commit;
