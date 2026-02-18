
-- Create app_role enum
CREATE TYPE public.app_role AS ENUM ('admin', 'employee');

-- Create user_roles table FIRST (before function that references it)
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role app_role NOT NULL,
  UNIQUE (user_id, role)
);
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- Create has_role function
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;

-- user_roles policies
CREATE POLICY "Authenticated users can read roles" ON public.user_roles FOR SELECT TO authenticated USING (true);
CREATE POLICY "Only admins can insert roles" ON public.user_roles FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Only admins can update roles" ON public.user_roles FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Only admins can delete roles" ON public.user_roles FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- Create profiles table
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view all profiles" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id);
CREATE POLICY "Users can insert own profile" ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);

-- Create activity_log table
CREATE TABLE public.activity_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  action_type TEXT NOT NULL,
  note_id UUID REFERENCES public.courier_notes(id) ON DELETE SET NULL,
  details TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.activity_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated can read activity" ON public.activity_log FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated can insert activity" ON public.activity_log FOR INSERT TO authenticated WITH CHECK (true);

-- Add columns to existing tables
ALTER TABLE public.courier_notes ADD COLUMN created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.courier_note_edits ADD COLUMN edited_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

-- Update RLS on courier_notes
DROP POLICY IF EXISTS "Public read access" ON public.courier_notes;
DROP POLICY IF EXISTS "Public insert access" ON public.courier_notes;
DROP POLICY IF EXISTS "Public update access" ON public.courier_notes;
DROP POLICY IF EXISTS "Public delete access" ON public.courier_notes;
CREATE POLICY "Authenticated read notes" ON public.courier_notes FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated insert notes" ON public.courier_notes FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated update notes" ON public.courier_notes FOR UPDATE TO authenticated USING (true);
CREATE POLICY "Only admins can delete notes" ON public.courier_notes FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- Update RLS on courier_note_edits
DROP POLICY IF EXISTS "Public read edits" ON public.courier_note_edits;
DROP POLICY IF EXISTS "Public insert edits" ON public.courier_note_edits;
CREATE POLICY "Authenticated read edits" ON public.courier_note_edits FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated insert edits" ON public.courier_note_edits FOR INSERT TO authenticated WITH CHECK (true);

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'name', NEW.email));
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();
