-- Authenticated deliveries of an event Kanop does not use are recorded too (status DONE, no payload, no
-- repository), so that their signed body cannot be replayed later under another event header.
alter table scm_delivery alter column repository_id drop not null;
