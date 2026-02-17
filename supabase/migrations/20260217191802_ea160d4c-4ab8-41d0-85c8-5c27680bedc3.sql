
-- Add edit tracking columns
ALTER TABLE public.courier_notes 
  ADD COLUMN updated_at TIMESTAMPTZ,
  ADD COLUMN edit_count INTEGER NOT NULL DEFAULT 0;

-- Create edit history table
CREATE TABLE public.courier_note_edits (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  note_id UUID NOT NULL REFERENCES public.courier_notes(id) ON DELETE CASCADE,
  old_issue TEXT NOT NULL,
  new_issue TEXT NOT NULL,
  old_customer_phone TEXT NOT NULL,
  new_customer_phone TEXT NOT NULL,
  edited_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.courier_note_edits ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read edits" ON public.courier_note_edits FOR SELECT USING (true);
CREATE POLICY "Public insert edits" ON public.courier_note_edits FOR INSERT WITH CHECK (true);
