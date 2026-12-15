create table story_tag (
    story_id bigint not null,
    name varchar(50) not null,
    constraint pk_story_tag primary key (story_id, name),
    constraint fk_story_tag_story foreign key (story_id) references story (id) on delete cascade
);

create table task_tag (
    task_id bigint not null,
    name varchar(50) not null,
    constraint pk_task_tag primary key (task_id, name),
    constraint fk_task_tag_task foreign key (task_id) references task (id) on delete cascade
);

create table feature_tag (
    feature_id bigint not null,
    name varchar(50) not null,
    constraint pk_feature_tag primary key (feature_id, name),
    constraint fk_feature_tag_feature foreign key (feature_id) references feature (id) on delete cascade
);
