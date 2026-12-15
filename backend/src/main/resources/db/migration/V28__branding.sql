-- Organisation branding (W.2). At most one row (id 1); no row, or a null column, means the Kanop default.
create table branding (
    id integer primary key,
    product_name varchar(40),
    brand_color varchar(7),
    login_message varchar(500),
    updated_at timestamp with time zone not null,
    constraint ck_branding_single_row check (id = 1)
);

-- Logos and favicon, stored only after sanitisation. hash is the sha-256 hex of content: the asset URLs carry
-- its first characters as their version.
create table branding_asset (
    kind varchar(16) primary key,
    content bytea not null,
    media_type varchar(32) not null,
    hash varchar(64) not null,
    updated_at timestamp with time zone not null,
    constraint ck_branding_asset_kind check (kind in ('LOGO_DARK', 'LOGO_LIGHT', 'FAVICON'))
);
