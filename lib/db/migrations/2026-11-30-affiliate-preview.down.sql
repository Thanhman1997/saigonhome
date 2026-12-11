-- Rollback for 2026-11-30-affiliate-preview.sql.
-- Run only on the isolated affiliate-preview Neon branch.

DROP TRIGGER IF EXISTS affiliate_booking_commission_sync ON public.bookings;
DROP FUNCTION IF EXISTS public.sync_affiliate_commission_status();
DROP TABLE IF EXISTS public.affiliate_commission_events;
DROP TABLE IF EXISTS public.affiliate_commissions;
DROP TABLE IF EXISTS public.affiliate_audit_logs;
DROP TABLE IF EXISTS public.affiliate_auth_tokens;
DROP TABLE IF EXISTS public.affiliate_sessions;
DROP TABLE IF EXISTS public.affiliate_payouts;
DROP TABLE IF EXISTS public.affiliate_referrals;
DROP TABLE IF EXISTS public.affiliate_clicks;
DROP TABLE IF EXISTS public.affiliate_links;
DROP TABLE IF EXISTS public.affiliate_partners;
DROP TABLE IF EXISTS public.affiliate_settings;
