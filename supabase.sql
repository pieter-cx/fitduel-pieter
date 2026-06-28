create table entries (
  player     text not null,
  date       date not null,
  steps      int not null default 0,
  calorie    boolean not null default false,
  activities jsonb not null default '[]',
  updated_at timestamptz not null default now(),
  primary key (player, date)
);

alter table entries enable row level security;

create policy "read"   on entries for select using (true);
create policy "insert" on entries for insert with check (true);
create policy "update" on entries for update using (true) with check (true);
