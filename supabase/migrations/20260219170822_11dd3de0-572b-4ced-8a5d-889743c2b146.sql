
-- Fund Flow Entries table
CREATE TABLE public.fund_flow_entries (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  entry_date DATE NOT NULL,
  opening_balance NUMERIC(12,2) NOT NULL DEFAULT 0,
  closing_balance NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_received NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_payment NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_advance NUMERIC(12,2) NOT NULL DEFAULT 0,
  closing_cash_in_hand NUMERIC(12,2) NOT NULL DEFAULT 0,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE
);

-- Fund Flow Line Items (received, payment, advance individually)
CREATE TABLE public.fund_flow_items (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  entry_id UUID NOT NULL REFERENCES public.fund_flow_entries(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL CHECK (item_type IN ('received', 'payment', 'advance')),
  particulars TEXT NOT NULL,
  amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.fund_flow_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fund_flow_items ENABLE ROW LEVEL SECURITY;

-- Policies for fund_flow_entries
CREATE POLICY "Authenticated can read fund_flow_entries" ON public.fund_flow_entries FOR SELECT USING (true);
CREATE POLICY "Authenticated can insert fund_flow_entries" ON public.fund_flow_entries FOR INSERT WITH CHECK (true);
CREATE POLICY "Authenticated can update fund_flow_entries" ON public.fund_flow_entries FOR UPDATE USING (true);
CREATE POLICY "Only admins can delete fund_flow_entries" ON public.fund_flow_entries FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));

-- Policies for fund_flow_items
CREATE POLICY "Authenticated can read fund_flow_items" ON public.fund_flow_items FOR SELECT USING (true);
CREATE POLICY "Authenticated can insert fund_flow_items" ON public.fund_flow_items FOR INSERT WITH CHECK (true);
CREATE POLICY "Authenticated can update fund_flow_items" ON public.fund_flow_items FOR UPDATE USING (true);
CREATE POLICY "Authenticated can delete fund_flow_items" ON public.fund_flow_items FOR DELETE USING (true);
