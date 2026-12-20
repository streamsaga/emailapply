-- ApplyFlow Initial PostgreSQL / Supabase Migration
-- Covers: profiles, gmail_accounts, companies, templates, attachments,
--         campaigns, campaign_recipients, sending_logs, daily_quotas, email_replies
-- Security: UUID keys, strict FKs, indexes, updated_at triggers, and Row Level Security (RLS)

create extension if not exists "pgcrypto";

-- Helper: auto-update updated_at
create or replace function public.handle_updated_at()
returns trigger as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$ language plpgsql;

-- ---------------------------------------------------------------------------
-- 1. profiles (1:1 with auth.users)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '',
  role_title text not null default '',
  university text not null default '',
  portfolio_url text not null default '',
  linkedin_url text not null default '',
  github_url text not null default '',
  phone text not null default '',
  location text not null default '',
  signature text not null default '',
  default_daily_budget integer not null default 25 check (default_daily_budget between 1 and 100),
  min_delay_seconds integer not null default 45 check (min_delay_seconds between 15 and 600),
  send_window_start text not null default '09:00',
  send_window_end text not null default '17:30',
  timezone text not null default 'UTC',
  skip_weekends boolean not null default true,
  require_manual_approval boolean not null default true,
  stop_on_reply boolean not null default true,
  notify_reply_received boolean not null default true,
  notify_campaign_completed boolean not null default true,
  notify_send_failure boolean not null default true,
  notify_daily_digest boolean not null default false,
  notify_quota_warning boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.handle_updated_at();

-- Auto-create profile row on Supabase auth signup
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(coalesce(new.email, ''), '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- 2. gmail_accounts (encrypted refresh tokens — NEVER exposed to client)
-- ---------------------------------------------------------------------------
create table if not exists public.gmail_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  gmail_email text not null,
  refresh_token_encrypted text not null,
  refresh_token_iv text not null,
  refresh_token_tag text not null,
  access_token_encrypted text,
  access_token_iv text,
  access_token_tag text,
  token_expiry timestamptz,
  scopes text[] not null default array['https://www.googleapis.com/auth/gmail.send'],
  connected boolean not null default true,
  authorized_at timestamptz not null default timezone('utc', now()),
  last_sync_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_gmail_accounts_user_id on public.gmail_accounts(user_id);

drop trigger if exists trg_gmail_accounts_updated_at on public.gmail_accounts;
create trigger trg_gmail_accounts_updated_at
  before update on public.gmail_accounts
  for each row execute function public.handle_updated_at();

-- ---------------------------------------------------------------------------
-- 3. companies
-- ---------------------------------------------------------------------------
create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  company_name text not null,
  recipient_email text not null,
  hr_name text not null default 'Hiring Team',
  job_position text not null,
  job_type text not null default 'Full-time'
    check (job_type in ('Full-time', 'Internship', 'Contract', 'Graduate Role')),
  company_website text not null default '',
  custom_message text not null default '',
  location text not null default '',
  notes text not null default '',
  status text not null default 'Not Applied'
    check (status in ('Not Applied', 'Queued', 'Sent', 'Replied', 'Rejected', 'Failed')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create unique index if not exists idx_companies_user_email_unique
  on public.companies (user_id, lower(recipient_email));
create index if not exists idx_companies_user_status on public.companies(user_id, status);
create index if not exists idx_companies_user_created on public.companies(user_id, created_at desc);

drop trigger if exists trg_companies_updated_at on public.companies;
create trigger trg_companies_updated_at
  before update on public.companies
  for each row execute function public.handle_updated_at();

-- ---------------------------------------------------------------------------
-- 4. templates
-- ---------------------------------------------------------------------------
create table if not exists public.templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  category text not null default 'Cold Outreach'
    check (category in ('Cold Outreach', 'Referral', 'Follow-up', 'Internship')),
  subject text not null,
  body_text text not null,
  body_html text not null default '',
  fallbacks jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_templates_user_id on public.templates(user_id, updated_at desc);

drop trigger if exists trg_templates_updated_at on public.templates;
create trigger trg_templates_updated_at
  before update on public.templates
  for each row execute function public.handle_updated_at();

-- ---------------------------------------------------------------------------
-- 5. attachments (private Supabase Storage bucket: resumes)
-- ---------------------------------------------------------------------------
create table if not exists public.attachments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  filename text not null,
  storage_path text not null unique,
  mime_type text not null default 'application/pdf',
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 10485760),
  version text not null default 'v1.0',
  target_role text not null default 'General',
  pages integer not null default 1,
  is_default boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_attachments_user_id on public.attachments(user_id, created_at desc);

drop trigger if exists trg_attachments_updated_at on public.attachments;
create trigger trg_attachments_updated_at
  before update on public.attachments
  for each row execute function public.handle_updated_at();

-- ---------------------------------------------------------------------------
-- 6. campaigns
-- ---------------------------------------------------------------------------
create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text not null default '',
  template_id uuid references public.templates(id) on delete set null,
  attachment_id uuid references public.attachments(id) on delete set null,
  status text not null default 'Draft'
    check (status in (
      'Draft', 'Validating', 'Approved', 'Queued', 'Sending',
      'Paused', 'Completed', 'Failed', 'Cancelled'
    )),
  daily_budget integer not null default 25 check (daily_budget between 1 and 100),
  delay_seconds integer not null default 45 check (delay_seconds between 15 and 600),
  send_window_start text not null default '09:00',
  send_window_end text not null default '17:30',
  timezone text not null default 'UTC',
  skip_weekends boolean not null default true,
  scheduled_start_at timestamptz not null default timezone('utc', now()),
  approved_by_user boolean not null default false,
  approved_at timestamptz,
  validation_summary jsonb not null default '{}'::jsonb,
  total_recipients integer not null default 0,
  queued_count integer not null default 0,
  accepted_count integer not null default 0,
  failed_count integer not null default 0,
  replied_count integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_campaigns_user_status on public.campaigns(user_id, status);
create index if not exists idx_campaigns_user_created on public.campaigns(user_id, created_at desc);

drop trigger if exists trg_campaigns_updated_at on public.campaigns;
create trigger trg_campaigns_updated_at
  before update on public.campaigns
  for each row execute function public.handle_updated_at();

-- ---------------------------------------------------------------------------
-- 7. campaign_recipients (idempotency key + per-recipient state machine)
-- ---------------------------------------------------------------------------
create table if not exists public.campaign_recipients (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  recipient_email text not null,
  company_name text not null,
  hr_name text not null default 'Hiring Team',
  rendered_subject text not null default '',
  rendered_text text not null default '',
  rendered_html text not null default '',
  idempotency_key text not null unique,
  status text not null default 'Draft'
    check (status in (
      'Draft', 'Queued', 'Sending', 'Accepted by Gmail',
      'Failed', 'Paused', 'Cancelled', 'Unknown Outcome', 'Skipped'
    )),
  attempt_count integer not null default 0,
  max_attempts integer not null default 3,
  gmail_message_id text,
  gmail_thread_id text,
  last_error_code text,
  last_error_message text,
  retry_eligible boolean not null default false,
  scheduled_for timestamptz,
  sent_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create unique index if not exists idx_campaign_recipients_unique
  on public.campaign_recipients(campaign_id, company_id);
create index if not exists idx_campaign_recipients_user_status
  on public.campaign_recipients(user_id, status, scheduled_for);
create index if not exists idx_campaign_recipients_campaign
  on public.campaign_recipients(campaign_id, status);

drop trigger if exists trg_campaign_recipients_updated_at on public.campaign_recipients;
create trigger trg_campaign_recipients_updated_at
  before update on public.campaign_recipients
  for each row execute function public.handle_updated_at();

-- ---------------------------------------------------------------------------
-- 8. sending_logs (audit log — no raw tokens or secrets stored)
-- ---------------------------------------------------------------------------
create table if not exists public.sending_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  campaign_id uuid references public.campaigns(id) on delete set null,
  campaign_recipient_id uuid references public.campaign_recipients(id) on delete set null,
  recipient_email text not null,
  event_type text not null
    check (event_type in (
      'queued', 'sending', 'accepted', 'failed_temporary',
      'failed_permanent', 'unknown_outcome', 'reconciled', 'paused',
      'resumed', 'cancelled', 'skipped'
    )),
  attempt integer not null default 1,
  gmail_message_id text,
  error_code text,
  error_message text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_sending_logs_user_created
  on public.sending_logs(user_id, created_at desc);
create index if not exists idx_sending_logs_campaign
  on public.sending_logs(campaign_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 9. daily_quotas (conservative per-user daily counter)
-- ---------------------------------------------------------------------------
create table if not exists public.daily_quotas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  quota_date date not null,
  sent_count integer not null default 0 check (sent_count >= 0),
  daily_limit integer not null default 50 check (daily_limit >= 1 and daily_limit <= 500),
  updated_at timestamptz not null default timezone('utc', now())
);

create unique index if not exists idx_daily_quotas_user_date
  on public.daily_quotas(user_id, quota_date);

-- Atomic quota reservation function for concurrent workers
create or replace function public.try_consume_daily_quota(
  p_user_id uuid,
  p_quota_date date,
  p_daily_limit integer
)
returns boolean as $$
declare
  v_updated integer;
begin
  insert into public.daily_quotas (user_id, quota_date, sent_count, daily_limit)
  values (p_user_id, p_quota_date, 0, p_daily_limit)
  on conflict (user_id, quota_date) do nothing;

  update public.daily_quotas
     set sent_count = sent_count + 1,
         daily_limit = p_daily_limit,
         updated_at = timezone('utc', now())
   where user_id = p_user_id
     and quota_date = p_quota_date
     and sent_count < p_daily_limit;

  get diagnostics v_updated = row_count;
  return v_updated = 1;
end;
$$ language plpgsql security definer;

-- ---------------------------------------------------------------------------
-- 10. email_replies
-- ---------------------------------------------------------------------------
create table if not exists public.email_replies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  campaign_id uuid references public.campaigns(id) on delete set null,
  company_id uuid references public.companies(id) on delete set null,
  gmail_thread_id text not null,
  gmail_message_id text not null,
  company_name text not null default '',
  contact_name text not null default '',
  contact_email text not null,
  subject text not null default '',
  snippet text not null default '',
  status text not null default 'Needs Reply'
    check (status in ('Needs Reply', 'Interview', 'Info Requested', 'Follow-up Sent', 'Declined')),
  unread boolean not null default true,
  received_at timestamptz not null default timezone('utc', now()),
  messages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create unique index if not exists idx_email_replies_user_msg
  on public.email_replies(user_id, gmail_message_id);
create index if not exists idx_email_replies_user_received
  on public.email_replies(user_id, received_at desc);

drop trigger if exists trg_email_replies_updated_at on public.email_replies;
create trigger trg_email_replies_updated_at
  before update on public.email_replies
  for each row execute function public.handle_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security (RLS) — strict user isolation
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.gmail_accounts enable row level security;
alter table public.companies enable row level security;
alter table public.templates enable row level security;
alter table public.attachments enable row level security;
alter table public.campaigns enable row level security;
alter table public.campaign_recipients enable row level security;
alter table public.sending_logs enable row level security;
alter table public.daily_quotas enable row level security;
alter table public.email_replies enable row level security;

-- profiles
create policy "profiles_select_own" on public.profiles for select using (auth.uid() = id);
create policy "profiles_update_own" on public.profiles for update using (auth.uid() = id);

-- gmail_accounts (NO client select/insert/update of encrypted tokens; backend uses service_role)
create policy "gmail_accounts_deny_direct_client" on public.gmail_accounts for all using (false);

-- companies
create policy "companies_all_own" on public.companies for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- templates
create policy "templates_all_own" on public.templates for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- attachments
create policy "attachments_all_own" on public.attachments for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- campaigns
create policy "campaigns_all_own" on public.campaigns for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- campaign_recipients
create policy "campaign_recipients_select_own" on public.campaign_recipients for select using (auth.uid() = user_id);

-- sending_logs
create policy "sending_logs_select_own" on public.sending_logs for select using (auth.uid() = user_id);

-- daily_quotas
create policy "daily_quotas_select_own" on public.daily_quotas for select using (auth.uid() = user_id);

-- email_replies
create policy "email_replies_all_own" on public.email_replies for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Private Supabase Storage bucket for resumes
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('resumes', 'resumes', false, 10485760, array['application/pdf'])
on conflict (id) do nothing;

create policy "resumes_owner_read" on storage.objects
  for select using (bucket_id = 'resumes' and auth.uid()::text = (storage.foldername(name))[1]);
create policy "resumes_owner_insert" on storage.objects
  for insert with check (bucket_id = 'resumes' and auth.uid()::text = (storage.foldername(name))[1]);
create policy "resumes_owner_delete" on storage.objects
  for delete using (bucket_id = 'resumes' and auth.uid()::text = (storage.foldername(name))[1]);
