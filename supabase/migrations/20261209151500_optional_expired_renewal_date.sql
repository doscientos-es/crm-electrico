-- The explicit expired status does not require a known renewal date.
alter table public.contracts drop constraint if exists contracts_expired_renewal_date_check;
