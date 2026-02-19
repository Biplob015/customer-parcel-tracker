
# Live Chat Messenger Feature — Courier Notes

## Overview

একটি সম্পূর্ণ পপ-আপ মেসেঞ্জার সিস্টেম তৈরি করা হবে যেখানে:
- যেকোনো **Employee** → **Rider Incharge** কে মেসেজ পাঠাতে পারবে
- **Rider Incharge** → যেকোনো Employee কে মেসেজ পাঠাতে পারবে
- **Admin** → সব কনভার্সেশন দেখতে পারবে
- রিয়েলটাইম নোটিফিকেশন + সাউন্ড

---

## Database Changes (Migrations)

### 1. `app_role` Enum আপডেট
বর্তমানে enum-এ শুধু `admin` ও `employee` আছে। নতুন রোল যোগ করতে হবে:
```sql
ALTER TYPE public.app_role ADD VALUE 'rider_incharge';
```

### 2. `chat_messages` টেবিল তৈরি
```sql
CREATE TABLE public.chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  receiver_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content text NOT NULL,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
```

### 3. RLS Policies for `chat_messages`
```sql
-- Sender or receiver can read their own messages
CREATE POLICY "Users can read own messages"
  ON public.chat_messages FOR SELECT
  USING (auth.uid() = sender_id OR auth.uid() = receiver_id OR has_role(auth.uid(), 'admin'));

-- Authenticated users can send messages
CREATE POLICY "Authenticated users can send messages"
  ON public.chat_messages FOR INSERT
  WITH CHECK (auth.uid() = sender_id);

-- Only sender or receiver can mark as read
CREATE POLICY "Users can update read status"
  ON public.chat_messages FOR UPDATE
  USING (auth.uid() = receiver_id);
```

### 4. Realtime Enable
```sql
ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_messages;
```

---

## Role & Permission Logic

| ভূমিকা | কাকে মেসেজ করতে পারবে |
|---|---|
| `employee` | শুধু `rider_incharge` কে |
| `rider_incharge` | যেকোনো `employee` কে |
| `admin` | সবাইকে, সব conversation দেখতে পারবে |

---

## নতুন ফাইল ও কম্পোনেন্ট

### `src/components/chat/ChatMessenger.tsx` (প্রধান পপ-আপ কম্পোনেন্ট)
- ফ্লোটিং বাটন (নিচে ডানদিকে) যেখানে unread count badge দেখাবে
- ক্লিক করলে স্লাইড-আপ পপ-আপ উইন্ডো খুলবে
- Admin হলে সব user-এর conversation list দেখাবে
- Rider Incharge হলে employee list দেখাবে
- Employee হলে শুধু Rider Incharge দেখাবে

### `src/components/chat/ChatWindow.tsx` (ভেতরের চ্যাট UI)
- মেসেজ বাবল (নিজের ডানে, অন্যজনের বামে)
- সময় timestamp
- Read receipt (✓✓)
- মেসেজ পাঠানোর ইনপুট

### `src/hooks/useChat.ts`
- Supabase Realtime subscription
- Messages fetch ও send
- Unread count tracking
- Notification + sound trigger

---

## UI Design (Advanced)

```text
┌─────────────────────────────────┐
│  💬 চ্যাট                    ✕ │
│─────────────────────────────────│
│  [👤 রহিম (Rider Incharge)]     │  ← conversation list
│  [👤 করিম (Employee)]           │
│─────────────────────────────────│
│  ┌─────────────────────────┐   │
│  │ করিমের সাথে চ্যাট      │   │  ← active chat
│  │─────────────────────────│   │
│  │        "কুরিয়ার রেডি?" │   │  ← received (left)
│  │ "হ্যাঁ, পাঠাও"         │   │  ← sent (right, blue)
│  │─────────────────────────│   │
│  │ [মেসেজ লিখুন...] [→]   │   │
│  └─────────────────────────┘   │
└─────────────────────────────────┘

       [💬 3]   ← floating button with badge
```

---

## Notification System

- **Realtime Subscription**: নতুন মেসেজ আসলে `chat_messages` টেবিলে `INSERT` event ধরা হবে
- **Sound**: `AudioContext` API দিয়ে browser-native "টুং" সাউন্ড জেনারেট করা হবে (কোনো external file ছাড়া)
- **Badge**: Floating button-এ unread count লাল badge হিসেবে দেখাবে
- **Toast notification**: মেসেজ এলে screen-এর কোণে preview সহ toast দেখাবে

---

## Implementation Steps

1. **Migration**: `app_role` enum-এ `rider_incharge` যোগ করো, `chat_messages` টেবিল তৈরি করো, RLS policies ও Realtime enable করো

2. **`useUserRole` hook আপডেট**: `isRiderIncharge` property যোগ করো, TypeScript type আপডেট করো

3. **`useChat.ts` hook তৈরি করো**: Messages fetch, send, mark as read, unread count, realtime subscription, notification sound

4. **`ChatMessenger.tsx` তৈরি করো**: Floating button + slide-up popup + conversation list + role-based user filtering

5. **`ChatWindow.tsx` তৈরি করো**: Message bubbles, timestamps, input field, send button

6. **`Notes.tsx`-এ ChatMessenger যোগ করো**: Page-এর নিচে floating component হিসেবে mount করো

7. **`UserManagement.tsx` আপডেট**: নতুন `rider_incharge` role create করার option যোগ করো

---

## Technical Notes

- Realtime subscription: `supabase.channel('chat').on('postgres_changes', ...)` pattern ব্যবহার করা হবে
- Sound: `AudioContext` দিয়ে 440Hz সাইন ওয়েভ টোন — কোনো audio file লাগবে না
- Admin view: সব users-এর conversation দেখতে পারবে, কিন্তু `sender_id` বা `receiver_id` যেকোনো একটি তার হলেই শুধু RLS কাজ করবে, তাই Admin-এর জন্য special RLS clause আছে (`has_role(auth.uid(), 'admin')`)
- Message bubble design: Tailwind CSS দিয়ে WhatsApp/iMessage-স্টাইল

