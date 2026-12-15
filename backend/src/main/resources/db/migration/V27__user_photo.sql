-- User photo (U.9). photo_hash is the sha-256 hex of the stored bytes, null without photo: DTOs build a
-- versioned photo URL from it without reading user_photo.
alter table app_user add column photo_hash varchar(64);

-- Last SSO picture claim seen for the identity: the picture is fetched again only when it changes.
alter table user_identity add column picture_url varchar(2048);

create table user_photo (
    user_id bigint primary key,
    content bytea not null,
    content_type varchar(32) not null,
    source varchar(16) not null,
    updated_at timestamp with time zone not null,
    constraint fk_user_photo_user foreign key (user_id) references app_user (id) on delete cascade
);
