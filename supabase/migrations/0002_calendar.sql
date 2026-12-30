-- Link a to-do reminder to its Google Calendar event so it can be moved or removed.
alter table todos add column if not exists calendar_event_id text;
