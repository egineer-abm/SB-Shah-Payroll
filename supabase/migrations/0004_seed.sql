-- SB Shah Payroll - 0004 starter reference data (safe to re-run)

insert into public.cash_accounts (name, account_type, opening_balance) values
  ('Main Cash', 'cash', 0),
  ('Bank Account', 'bank', 0)
on conflict (name) do nothing;

insert into public.salary_components (code, name, component_type, calculation_method, default_amount, default_percentage, is_statutory, display_order) values
  ('HOUSE_RENT', 'House Rent', 'earning', 'fixed', 5000, null, false, 10),
  ('CONVEYANCE', 'Conveyance', 'earning', 'fixed', 2000, null, false, 20),
  ('SITE_ALLOWANCE', 'Site Allowance', 'earning', 'fixed', 0, null, false, 30),
  ('OTHER_ALLOWANCE', 'Other Allowance', 'earning', 'fixed', 0, null, false, 40),
  ('INCOME_TAX', 'Income Tax', 'deduction', 'fixed', 0, null, true, 50),
  ('EOBI', 'EOBI', 'deduction', 'fixed', 0, null, true, 60),
  ('OTHER_DEDUCTION', 'Other Deduction', 'deduction', 'fixed', 0, null, false, 70)
on conflict (code) do nothing;
