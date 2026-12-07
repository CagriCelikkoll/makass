-- Elle eklenen randevularda telefon ve soyad boş kalabilir.
-- Online kayıt book_appointment içinde bu alanları zorunlu tutmaya devam eder.

alter table public.appointments
  alter column last_name drop not null,
  alter column phone drop not null;

alter table public.appointments
  drop constraint appointments_phone_e164;

alter table public.appointments
  add constraint appointments_phone_e164
  check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$');

alter table public.appointments
  drop constraint appointments_name_length;

alter table public.appointments
  add constraint appointments_name_length
  check (
    char_length(btrim(first_name)) between 1 and 80
    and (
      last_name is null
      or char_length(btrim(last_name)) between 1 and 80
    )
  );
