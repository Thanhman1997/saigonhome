-- Production candidate only. Do not execute until an independent backup/restore,
-- isolated rehearsal and explicit approval have been completed.
-- Verify the Neon project, branch and database independently before execution.
-- Run the whole file in one transaction; do not execute individual statements.
-- The bookings lock blocks booking writes until the transaction finishes.
-- This migration does not backfill existing bookings or remove existing data.
-- The preview .down.sql deletes Affiliate data and is not a production rollback.

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '2min';

DO $$
BEGIN
  IF to_regclass('public.bookings') IS NULL THEN
    RAISE EXCEPTION 'Preflight failed: public.bookings is missing';
  END IF;

  IF (SELECT count(*) FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'bookings'
        AND is_nullable = 'NO'
        AND ((column_name = 'id' AND data_type = 'integer')
          OR (column_name IN ('status', 'payment_status') AND data_type = 'text'))) <> 3 THEN
    RAISE EXCEPTION 'Preflight failed: incompatible bookings columns';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.bookings'::regclass AND contype = 'p'
      AND conkey = ARRAY[(SELECT attnum FROM pg_attribute
                          WHERE attrelid = 'public.bookings'::regclass AND attname = 'id')]::smallint[]
  ) THEN
    RAISE EXCEPTION 'Preflight failed: bookings.id is not the sole primary key';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
             WHERE n.nspname = 'public' AND left(c.relname, 10) = 'affiliate_') THEN
    RAISE EXCEPTION 'Preflight failed: affiliate relation already exists; inspect schema before proceeding';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
             WHERE n.nspname = 'public' AND p.proname = 'sync_affiliate_commission_status')
     OR EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.bookings'::regclass
                AND tgname = 'affiliate_booking_commission_sync' AND NOT tgisinternal) THEN
    RAISE EXCEPTION 'Preflight failed: Affiliate trigger or function already exists';
  END IF;
END;
$$;

LOCK TABLE public.bookings IN SHARE ROW EXCLUSIVE MODE;

CREATE TABLE public.affiliate_settings (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  default_commission_rate numeric(5, 2) NOT NULL DEFAULT 0.00 CHECK (default_commission_rate >= 0 AND default_commission_rate <= 100),
  attribution_days smallint NOT NULL DEFAULT 30 CHECK (attribution_days BETWEEN 1 AND 365),
  partner_link_creation_enabled boolean NOT NULL DEFAULT false,
  partner_booking_value_visible boolean NOT NULL DEFAULT false,
  cancellation_policy text NOT NULL DEFAULT 'cancel_unpaid' CHECK (cancellation_policy IN ('cancel_unpaid', 'reject_unpaid')),
  updated_by text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.affiliate_settings (id) VALUES (1);

CREATE TABLE public.affiliate_partners (
  id serial PRIMARY KEY,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
  email text NOT NULL,
  phone text,
  channel text,
  affiliate_code text NOT NULL UNIQUE CHECK (affiliate_code ~ '^[A-Z0-9][A-Z0-9_-]{2,31}$'),
  commission_rate numeric(5, 2) NOT NULL DEFAULT 0.00 CHECK (commission_rate >= 0 AND commission_rate <= 100),
  status text NOT NULL DEFAULT 'pending_invite' CHECK (status IN ('pending_invite', 'active', 'suspended', 'disabled')),
  role text NOT NULL DEFAULT 'AFFILIATE_PARTNER' CHECK (role = 'AFFILIATE_PARTNER'),
  password_hash text,
  payout_details_encrypted text,
  joined_at timestamptz,
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX affiliate_partners_email_lower_key ON public.affiliate_partners (lower(email));
CREATE INDEX affiliate_partners_status_created_idx ON public.affiliate_partners (status, created_at DESC);

CREATE TABLE public.affiliate_links (
  id serial PRIMARY KEY,
  partner_id integer NOT NULL REFERENCES public.affiliate_partners(id) ON DELETE RESTRICT,
  link_code text NOT NULL CHECK (link_code ~ '^[a-z0-9][a-z0-9_-]{2,63}$'),
  campaign_name text NOT NULL CHECK (length(trim(campaign_name)) BETWEEN 1 AND 120),
  target_path text NOT NULL DEFAULT '/' CHECK (target_path LIKE '/%' AND target_path NOT LIKE '//%'),
  active boolean NOT NULL DEFAULT true,
  is_primary boolean NOT NULL DEFAULT false,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (partner_id, link_code)
);

CREATE UNIQUE INDEX affiliate_links_one_primary_per_partner_idx ON public.affiliate_links (partner_id) WHERE is_primary;
CREATE INDEX affiliate_links_partner_active_idx ON public.affiliate_links (partner_id, active, created_at DESC);

CREATE TABLE public.affiliate_clicks (
  id serial PRIMARY KEY,
  partner_id integer NOT NULL REFERENCES public.affiliate_partners(id) ON DELETE RESTRICT,
  link_id integer NOT NULL REFERENCES public.affiliate_links(id) ON DELETE RESTRICT,
  visitor_hash text NOT NULL CHECK (length(visitor_hash) = 64),
  referrer_origin text,
  clicked_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX affiliate_clicks_partner_date_idx ON public.affiliate_clicks (partner_id, clicked_at DESC);
CREATE INDEX affiliate_clicks_link_date_idx ON public.affiliate_clicks (link_id, clicked_at DESC);
CREATE INDEX affiliate_clicks_unique_visitors_idx ON public.affiliate_clicks (partner_id, visitor_hash, clicked_at DESC);

CREATE TABLE public.affiliate_referrals (
  id serial PRIMARY KEY,
  booking_id integer NOT NULL UNIQUE REFERENCES public.bookings(id) ON DELETE RESTRICT,
  partner_id integer NOT NULL REFERENCES public.affiliate_partners(id) ON DELETE RESTRICT,
  link_id integer NOT NULL REFERENCES public.affiliate_links(id) ON DELETE RESTRICT,
  attributed_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  source text NOT NULL DEFAULT 'first_party_cookie' CHECK (source IN ('first_party_cookie', 'admin'))
);

CREATE INDEX affiliate_referrals_partner_date_idx ON public.affiliate_referrals (partner_id, attributed_at DESC);

CREATE TABLE public.affiliate_payouts (
  id serial PRIMARY KEY,
  partner_id integer NOT NULL REFERENCES public.affiliate_partners(id) ON DELETE RESTRICT,
  amount_vnd bigint NOT NULL CHECK (amount_vnd > 0),
  status text NOT NULL DEFAULT 'paid' CHECK (status IN ('paid', 'cancelled')),
  payment_method text NOT NULL CHECK (length(trim(payment_method)) BETWEEN 1 AND 60),
  transaction_reference text,
  note text,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX affiliate_payouts_partner_paid_idx ON public.affiliate_payouts (partner_id, paid_at DESC);

CREATE TABLE public.affiliate_commissions (
  id serial PRIMARY KEY,
  referral_id integer NOT NULL UNIQUE REFERENCES public.affiliate_referrals(id) ON DELETE RESTRICT,
  booking_id integer NOT NULL UNIQUE REFERENCES public.bookings(id) ON DELETE RESTRICT,
  partner_id integer NOT NULL REFERENCES public.affiliate_partners(id) ON DELETE RESTRICT,
  payout_id integer REFERENCES public.affiliate_payouts(id) ON DELETE RESTRICT,
  base_amount_vnd bigint NOT NULL CHECK (base_amount_vnd >= 0),
  commission_rate numeric(5, 2) NOT NULL CHECK (commission_rate >= 0 AND commission_rate <= 100),
  commission_amount_vnd bigint NOT NULL CHECK (commission_amount_vnd >= 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'paid', 'rejected', 'cancelled')),
  approved_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX affiliate_commissions_partner_status_date_idx ON public.affiliate_commissions (partner_id, status, created_at DESC);
CREATE INDEX affiliate_commissions_booking_idx ON public.affiliate_commissions (booking_id);

CREATE TABLE public.affiliate_sessions (
  id serial PRIMARY KEY,
  partner_id integer NOT NULL REFERENCES public.affiliate_partners(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE CHECK (length(token_hash) = 64),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX affiliate_sessions_partner_expiry_idx ON public.affiliate_sessions (partner_id, expires_at DESC);

CREATE TABLE public.affiliate_auth_tokens (
  id serial PRIMARY KEY,
  partner_id integer NOT NULL REFERENCES public.affiliate_partners(id) ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose IN ('invite', 'password_reset')),
  token_hash text NOT NULL UNIQUE CHECK (length(token_hash) = 64),
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX affiliate_auth_tokens_partner_purpose_idx ON public.affiliate_auth_tokens (partner_id, purpose, expires_at DESC);

CREATE TABLE public.affiliate_audit_logs (
  id serial PRIMARY KEY,
  actor_type text NOT NULL CHECK (actor_type IN ('admin', 'partner', 'system')),
  actor_identifier text,
  subject_partner_id integer REFERENCES public.affiliate_partners(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id integer,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX affiliate_audit_logs_partner_date_idx ON public.affiliate_audit_logs (subject_partner_id, created_at DESC);
CREATE INDEX affiliate_audit_logs_entity_idx ON public.affiliate_audit_logs (entity_type, entity_id, created_at DESC);

CREATE TABLE public.affiliate_commission_events (
  id serial PRIMARY KEY,
  commission_id integer NOT NULL REFERENCES public.affiliate_commissions(id) ON DELETE RESTRICT,
  previous_status text CHECK (previous_status IS NULL OR previous_status IN ('pending', 'approved', 'paid', 'rejected', 'cancelled')),
  next_status text NOT NULL CHECK (next_status IN ('pending', 'approved', 'paid', 'rejected', 'cancelled')),
  actor_type text NOT NULL CHECK (actor_type IN ('admin', 'system')),
  actor_identifier text,
  note text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX affiliate_commission_events_history_idx ON public.affiliate_commission_events (commission_id, created_at DESC);

CREATE FUNCTION public.sync_affiliate_commission_status()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
  current_commission_status text;
  next_commission_status text;
  policy text;
BEGIN
  SELECT commission.status
    INTO current_commission_status
    FROM public.affiliate_commissions AS commission
    WHERE commission.booking_id = NEW.id
    FOR UPDATE;

  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  next_commission_status := current_commission_status;
  SELECT cancellation_policy INTO policy FROM public.affiliate_settings WHERE id = 1;

  IF current_commission_status = 'pending'
    AND NEW.status = 'completed'
    AND NEW.payment_status = 'PAID' THEN
    next_commission_status := 'approved';
  ELSIF current_commission_status IN ('pending', 'approved')
    AND (
      NEW.status IN ('cancelled', 'rejected')
      OR NEW.payment_status IN ('REFUNDED', 'FAILED', 'PAYMENT_FAILED', 'CANCELLED')
      OR (
        current_commission_status = 'approved'
        AND (NEW.status <> 'completed' OR NEW.payment_status <> 'PAID')
      )
    ) THEN
    next_commission_status := CASE WHEN policy = 'reject_unpaid' THEN 'rejected' ELSE 'cancelled' END;
  ELSIF current_commission_status = 'paid'
    AND (
      (NEW.status IN ('cancelled', 'rejected') AND OLD.status NOT IN ('cancelled', 'rejected'))
      OR (NEW.payment_status IN ('REFUNDED', 'FAILED', 'PAYMENT_FAILED', 'CANCELLED') AND OLD.payment_status NOT IN ('REFUNDED', 'FAILED', 'PAYMENT_FAILED', 'CANCELLED'))
    ) THEN
    INSERT INTO public.affiliate_commission_events (commission_id, previous_status, next_status, actor_type, note, details)
      SELECT id, 'paid', 'paid', 'system', 'Paid commission requires manual review after booking cancellation or refund.',
        jsonb_build_object('bookingStatus', NEW.status, 'paymentStatus', NEW.payment_status)
      FROM public.affiliate_commissions WHERE booking_id = NEW.id;
    INSERT INTO public.affiliate_audit_logs (actor_type, actor_identifier, subject_partner_id, action, entity_type, entity_id, details)
      SELECT 'system', 'booking-status-trigger', partner_id, 'paid_commission_refund_review', 'commission', id,
        jsonb_build_object('bookingStatus', NEW.status, 'paymentStatus', NEW.payment_status)
      FROM public.affiliate_commissions WHERE booking_id = NEW.id;
    RETURN NEW;
  END IF;

  IF next_commission_status <> current_commission_status THEN
    UPDATE public.affiliate_commissions
      SET status = next_commission_status,
          approved_at = CASE WHEN next_commission_status = 'approved' THEN COALESCE(approved_at, now()) ELSE approved_at END,
          updated_at = now()
      WHERE booking_id = NEW.id;

    INSERT INTO public.affiliate_commission_events (commission_id, previous_status, next_status, actor_type, note, details)
      VALUES (
        (SELECT id FROM public.affiliate_commissions WHERE booking_id = NEW.id),
        current_commission_status,
        next_commission_status,
        'system',
        'Status synchronized from booking eligibility.',
        jsonb_build_object('bookingStatus', NEW.status, 'paymentStatus', NEW.payment_status)
      );

    INSERT INTO public.affiliate_audit_logs (actor_type, actor_identifier, subject_partner_id, action, entity_type, entity_id, details)
      SELECT 'system', 'booking-status-trigger', partner_id, 'commission_status_changed', 'commission', id,
        jsonb_build_object('to', next_commission_status, 'bookingStatus', NEW.status, 'paymentStatus', NEW.payment_status)
      FROM public.affiliate_commissions WHERE booking_id = NEW.id;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER affiliate_booking_commission_sync
AFTER UPDATE OF status, payment_status ON public.bookings
FOR EACH ROW
EXECUTE FUNCTION public.sync_affiliate_commission_status();

COMMIT;
