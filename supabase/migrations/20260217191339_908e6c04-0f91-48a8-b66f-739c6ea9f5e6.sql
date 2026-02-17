
CREATE TABLE public.courier_notes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  customer_phone TEXT NOT NULL,
  issue TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.courier_notes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read access" ON public.courier_notes FOR SELECT USING (true);
CREATE POLICY "Public insert access" ON public.courier_notes FOR INSERT WITH CHECK (true);
CREATE POLICY "Public update access" ON public.courier_notes FOR UPDATE USING (true);
CREATE POLICY "Public delete access" ON public.courier_notes FOR DELETE USING (true);
