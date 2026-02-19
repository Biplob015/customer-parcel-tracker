
-- Step 1: Add rider_incharge to app_role enum
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'rider_incharge';

-- Step 2: Create chat_messages table
CREATE TABLE IF NOT EXISTS public.chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  receiver_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content text NOT NULL,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Step 3: Enable RLS
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

-- Step 4: RLS Policies
CREATE POLICY "Users can read own messages"
  ON public.chat_messages FOR SELECT
  USING (
    auth.uid() = sender_id 
    OR auth.uid() = receiver_id 
    OR public.has_role(auth.uid(), 'admin')
  );

CREATE POLICY "Authenticated users can send messages"
  ON public.chat_messages FOR INSERT
  WITH CHECK (auth.uid() = sender_id);

CREATE POLICY "Users can update read status"
  ON public.chat_messages FOR UPDATE
  USING (auth.uid() = receiver_id OR auth.uid() = sender_id OR public.has_role(auth.uid(), 'admin'));

-- Step 5: Enable Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_messages;
