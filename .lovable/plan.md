

# Steadfast লিমিট শেষ হলে BD Courier ফলব্যাক সিস্টেম

## সমস্যা
Steadfast কুরিয়ারের ফ্রড চেক API-তে দৈনিক/মাসিক লিমিট আছে। লিমিট শেষ হলে Steadfast API এরর রিটার্ন করে এবং Steadfast এর ডাটা 0 দেখায়।

## সমাধান
Steadfast API ফেইল করলে (লিমিট শেষ বা এরর), BD Courier API থেকে Steadfast এর ডাটা বের করে ব্যবহার করা হবে।

## কীভাবে কাজ করবে

1. প্রথমে Steadfast API কল হবে যথারীতি
2. যদি Steadfast API এরর দেয় (HTTP 429 rate limit বা অন্য কোনো এরর) অথবা ডাটা 0 রিটার্ন করে:
   - BD Courier API এর রেসপন্স থেকে `steadfast` অবজেক্টের ডাটা নিয়ে Steadfast রেজাল্ট তৈরি করা হবে
   - `total_parcel`, `success_parcel`, `cancelled_parcel` ফিল্ড থেকে ডাটা ম্যাপ হবে
3. UI তে কোনো পরিবর্তন লাগবে না -- Steadfast সেকশনে আগের মতোই ডাটা দেখাবে

## টেকনিক্যাল ডিটেইলস

### `supabase/functions/courier-search/index.ts`

- `searchSteadfast` ফাংশনে এরর ধরার সময় একটি ফ্ল্যাগ (`steadfastFailed`) রিটার্ন করা হবে, অথবা রেসপন্স স্ট্যাটাস কোড চেক করা হবে (429 = rate limited)
- মূল `serve` হ্যান্ডলারে লজিক আপডেট:
  - Pathao, Steadfast, BD Courier তিনটিই `Promise.all` দিয়ে প্যারালেলে কল হবে (আগের মতোই)
  - Steadfast রেজাল্ট 0 আসলে BD Courier রেসপন্সের `steadfast` অবজেক্ট থেকে ডাটা নেওয়া হবে:
    ```
    if (steadfast.total === 0 && bdcourier) {
      const bdSteadfast = bdcourier.couriers.find(c => c.name.toLowerCase().includes("steadfast"));
      if (bdSteadfast && bdSteadfast.total_parcel > 0) {
        steadfast.total = bdSteadfast.total_parcel;
        steadfast.delivered = bdSteadfast.success_parcel;
        steadfast.returned = bdSteadfast.cancel_parcel;
      }
    }
    ```
  - `totalSummary` এই আপডেটেড Steadfast ডাটা দিয়েই ক্যালকুলেট হবে
- রেসপন্সে একটি `steadfastSource` ফিল্ড যোগ করা যেতে পারে (`"steadfast"` বা `"bdcourier"`) -- ঐচ্ছিক

### পরিবর্তিত ফাইল
- `supabase/functions/courier-search/index.ts` -- ফলব্যাক লজিক যোগ

### কোনো পরিবর্তন লাগবে না
- `src/pages/Index.tsx` -- UI একই থাকবে

