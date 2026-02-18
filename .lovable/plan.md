

# কুরিয়ার নোট লগইন সিস্টেম ও রোল-বেসড এক্সেস

## সারসংক্ষেপ
কুরিয়ার নোট সিস্টেমে লগইন যুক্ত করা হবে। দুই ধরনের ইউজার থাকবে: **অ্যাডমিন** এবং **এমপ্লয়ি**। অ্যাডমিন নোট ডিলিট করতে পারবে, এমপ্লয়ি পারবে না। সবার অ্যাক্টিভিটি (কে তৈরি করেছে, এডিট করেছে, স্ট্যাটাস চেঞ্জ করেছে) ট্র্যাক করা হবে।

## যা যা হবে

### 1. ডাটাবেস পরিবর্তন

- **`profiles` টেবিল তৈরি** - ইউজারের নাম সংরক্ষণের জন্য (auth.users এর সাথে linked)
- **`user_roles` টেবিল তৈরি** - অ্যাডমিন/এমপ্লয়ি রোল আলাদা টেবিলে রাখা হবে (নিরাপত্তার জন্য)
- **`activity_log` টেবিল তৈরি** - কে কখন কি করেছে (create, edit, status change, delete) সব রেকর্ড থাকবে
- **`courier_notes` টেবিলে `created_by` কলাম যোগ** - কে নোট তৈরি করেছে তা ট্র্যাক করতে
- **`courier_note_edits` টেবিলে `edited_by` কলাম যোগ** - কে এডিট করেছে তা ট্র্যাক করতে
- সব টেবিলে সঠিক RLS পলিসি সেট করা হবে
- `has_role()` সিকিউরিটি ফাংশন তৈরি করা হবে
- নতুন ইউজার সাইনআপ করলে অটোমেটিক প্রোফাইল তৈরি হবে (trigger)

### 2. নতুন পেজ ও কম্পোনেন্ট

- **লগইন পেজ (`/auth`)** - ইমেইল ও পাসওয়ার্ড দিয়ে লগইন/সাইনআপ ফর্ম
- **Auth Guard কম্পোনেন্ট** - `/notes` পেজে লগইন ছাড়া ঢুকতে পারবে না
- **অ্যাক্টিভিটি লগ সেকশন** - নোট পেজে একটি ট্যাব/সেকশন যেখানে সব অ্যাক্টিভিটি দেখা যাবে

### 3. Notes পেজে পরিবর্তন

- লগইন না থাকলে `/auth` পেজে রিডাইরেক্ট
- অ্যাডমিন হলে প্রতিটি নোটে **ডিলিট বাটন** দেখাবে
- এমপ্লয়ি হলে ডিলিট বাটন থাকবে না
- নোট তৈরি, এডিট, স্ট্যাটাস চেঞ্জ, ডিলিট - সব অ্যাক্টিভিটি লগে সেভ হবে
- হেডারে লগআউট বাটন ও ইউজারের নাম দেখাবে
- অ্যাক্টিভিটি ট্যাব যোগ হবে যেখানে সব কার্যকলাপ দেখা যাবে

### 4. হোম পেজ পরিবর্তন

- কুরিয়ার নোট বাটনে ক্লিক করলে লগইন চেক হবে
- লগইন না থাকলে `/auth` পেজে যাবে

---

## টেকনিক্যাল ডিটেইলস

### ডাটাবেস স্কিমা

```text
profiles
+----------+--------+
| id (FK)  | uuid   |  -> auth.users(id)
| name     | text   |
+----------+--------+

user_roles
+----------+----------+
| user_id  | uuid     |  -> auth.users(id)
| role     | app_role |  ('admin' | 'employee')
+----------+----------+

activity_log
+-------------+-----------+
| id          | uuid      |
| user_id     | uuid      |  -> auth.users(id)
| action_type | text      |  (create/edit/status_change/delete)
| note_id     | uuid      |
| details     | text      |
| created_at  | timestamp |
+-------------+-----------+

courier_notes (modified)
+ created_by  | uuid (nullable, FK -> auth.users)

courier_note_edits (modified)
+ edited_by   | uuid (nullable, FK -> auth.users)
```

### RLS পলিসি

- `courier_notes`: শুধু authenticated ইউজাররা CRUD করতে পারবে; DELETE শুধু admin
- `activity_log`: authenticated ইউজাররা read ও insert করতে পারবে
- `profiles`: ইউজার নিজের প্রোফাইল read/update করতে পারবে
- `user_roles`: authenticated ইউজাররা read করতে পারবে (insert/update শুধু admin)

### নতুন ফাইল

- `src/pages/Auth.tsx` - লগইন/সাইনআপ পেজ
- `src/hooks/useAuth.ts` - authentication state ম্যানেজমেন্ট হুক
- `src/hooks/useUserRole.ts` - ইউজারের রোল চেক করার হুক
- `src/components/ActivityLog.tsx` - অ্যাক্টিভিটি লগ কম্পোনেন্ট

### পরিবর্তিত ফাইল

- `src/App.tsx` - নতুন রাউট যোগ (`/auth`)
- `src/pages/Notes.tsx` - auth guard, delete button, activity logging, logout button
- `src/pages/Index.tsx` - কুরিয়ার নোট লিংকে auth চেক
- `supabase/config.toml` - কোনো পরিবর্তন নেই (edge function auth আগের মতোই)

### গুরুত্বপূর্ণ নোট

- প্রথম অ্যাডমিন ইউজার ম্যানুয়ালি ডাটাবেসে সেট করতে হবে (SQL query দিয়ে)
- ইমেইল ভেরিফিকেশন ডিফল্টভাবে চালু থাকবে
- হোম পেজের কুরিয়ার সার্চ ফিচার পাবলিক থাকবে, শুধু নোট সিস্টেমে লগইন লাগবে

