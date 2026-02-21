
-- Employees table (separate from system users)
CREATE TABLE public.employees (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  designation TEXT,
  basic_salary NUMERIC NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ
);

ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can read employees" ON public.employees FOR SELECT USING (true);
CREATE POLICY "Admins can insert employees" ON public.employees FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can update employees" ON public.employees FOR UPDATE USING (has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can delete employees" ON public.employees FOR DELETE USING (has_role(auth.uid(), 'admin'));

-- Salary sheets (monthly header)
CREATE TABLE public.salary_sheets (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  sheet_month DATE NOT NULL, -- first day of month
  status TEXT NOT NULL DEFAULT 'draft', -- draft, finalized
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finalized_at TIMESTAMPTZ,
  UNIQUE(sheet_month)
);

ALTER TABLE public.salary_sheets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can read salary_sheets" ON public.salary_sheets FOR SELECT USING (true);
CREATE POLICY "Admins can insert salary_sheets" ON public.salary_sheets FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can update salary_sheets" ON public.salary_sheets FOR UPDATE USING (has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can delete salary_sheets" ON public.salary_sheets FOR DELETE USING (has_role(auth.uid(), 'admin'));

-- Salary sheet items (per employee per month)
CREATE TABLE public.salary_sheet_items (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  sheet_id UUID NOT NULL REFERENCES public.salary_sheets(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  basic_salary NUMERIC NOT NULL DEFAULT 0,
  bonus NUMERIC NOT NULL DEFAULT 0,
  overtime NUMERIC NOT NULL DEFAULT 0,
  deduction NUMERIC NOT NULL DEFAULT 0,
  advance NUMERIC NOT NULL DEFAULT 0, -- auto from fund flow advance
  other_allowance NUMERIC NOT NULL DEFAULT 0,
  other_allowance_note TEXT,
  net_payable NUMERIC NOT NULL DEFAULT 0, -- calculated
  paid_amount NUMERIC NOT NULL DEFAULT 0, -- how much actually paid
  is_paid BOOLEAN NOT NULL DEFAULT false,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(sheet_id, employee_id)
);

ALTER TABLE public.salary_sheet_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can read salary_sheet_items" ON public.salary_sheet_items FOR SELECT USING (true);
CREATE POLICY "Admins can insert salary_sheet_items" ON public.salary_sheet_items FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can update salary_sheet_items" ON public.salary_sheet_items FOR UPDATE USING (has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can delete salary_sheet_items" ON public.salary_sheet_items FOR DELETE USING (has_role(auth.uid(), 'admin'));
