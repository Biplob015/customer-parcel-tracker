import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { messages } = await req.json();
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    // Get auth token to fetch contextual data
    const authHeader = req.headers.get("Authorization");
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey, {
      global: { headers: { Authorization: authHeader || "" } },
    });

    // Fetch recent fund flow data for context
    let contextInfo = "";
    try {
      const today = new Date();
      const monthStart = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-01`;
      const { data: entries } = await supabase
        .from("fund_flow_entries")
        .select("entry_date, opening_balance, closing_balance, total_received, total_payment, total_advance, closing_cash_in_hand")
        .gte("entry_date", monthStart)
        .order("entry_date", { ascending: false })
        .limit(31);

      if (entries && entries.length > 0) {
        const totalRec = entries.reduce((s, e) => s + Number(e.total_received), 0);
        const totalPay = entries.reduce((s, e) => s + Number(e.total_payment), 0);
        const totalAdv = entries.reduce((s, e) => s + Number(e.total_advance), 0);
        const lastEntry = entries[0];
        contextInfo += `\n\n📊 এই মাসের ফান্ড ফ্লো সামারি (${entries.length} দিন):
- মোট আয়: ৳${totalRec.toFixed(2)}
- মোট ব্যয়: ৳${totalPay.toFixed(2)}
- মোট অ্যাডভান্স: ৳${totalAdv.toFixed(2)}
- নেট মুনাফা: ৳${(totalRec - totalPay).toFixed(2)}
- সর্বশেষ ক্লোজিং ক্যাশ: ৳${Number(lastEntry.closing_cash_in_hand).toFixed(2)}
- সর্বশেষ এন্ট্রি তারিখ: ${lastEntry.entry_date}`;
      }

      // Fetch courier notes summary
      const { data: notes, count: noteCount } = await supabase
        .from("courier_notes")
        .select("status", { count: "exact" });

      if (notes) {
        const pending = notes.filter(n => n.status === "pending").length;
        const resolved = notes.filter(n => n.status === "resolved").length;
        const returned = notes.filter(n => n.status === "returned").length;
        contextInfo += `\n\n📦 কুরিয়ার নোট সামারি:
- মোট: ${noteCount || notes.length}টি
- পেন্ডিং: ${pending}টি
- সমাধান: ${resolved}টি
- রিটার্ন: ${returned}টি`;
      }

      // Fetch employee count
      const { count: empCount } = await supabase
        .from("employees")
        .select("id", { count: "exact", head: true })
        .eq("is_active", true);

      if (empCount !== null) {
        contextInfo += `\n\n👥 সক্রিয় কর্মচারী: ${empCount} জন`;
      }

      // Fetch latest salary sheet data
      const { data: latestSheet } = await supabase
        .from("salary_sheets")
        .select("id, sheet_month, status")
        .order("sheet_month", { ascending: false })
        .limit(1)
        .single();

      if (latestSheet) {
        const { data: salaryItems } = await supabase
          .from("salary_sheet_items")
          .select("basic_salary, bonus, overtime, commission, other_allowance, advance, deduction, net_payable, duty_days, is_paid, paid_amount, employee_id")
          .eq("sheet_id", latestSheet.id);

        if (salaryItems && salaryItems.length > 0) {
          const totalNet = salaryItems.reduce((s, i) => s + Number(i.net_payable), 0);
          const totalPaid = salaryItems.reduce((s, i) => s + Number(i.paid_amount), 0);
          const totalBonus = salaryItems.reduce((s, i) => s + Number(i.bonus), 0);
          const totalAdvance = salaryItems.reduce((s, i) => s + Number(i.advance), 0);
          const totalDeduction = salaryItems.reduce((s, i) => s + Number(i.deduction), 0);
          const paidCount = salaryItems.filter(i => i.is_paid).length;
          const due = totalNet - totalPaid;
          contextInfo += `\n\n💰 সর্বশেষ স্যালারি শিট (${latestSheet.sheet_month}, ${latestSheet.status}):
- মোট কর্মচারী: ${salaryItems.length} জন
- মোট নেট বেতন: ৳${totalNet.toFixed(2)}
- মোট পরিশোধিত: ৳${totalPaid.toFixed(2)}
- বকেয়া: ৳${due.toFixed(2)}
- মোট বোনাস: ৳${totalBonus.toFixed(2)}
- মোট অ্যাডভান্স: ৳${totalAdvance.toFixed(2)}
- মোট কর্তন: ৳${totalDeduction.toFixed(2)}
- পরিশোধিত: ${paidCount}/${salaryItems.length} জন`;
        }
      }
    } catch (e) {
      console.error("Context fetch error:", e);
    }

    const systemPrompt = `তুমি Quick-Shop এর একটি বাংলা AI অ্যাসিস্ট্যান্ট। তোমার নাম "Quick AI"।

তোমার কাজ:
1. অ্যাকাউন্টিং হিসাব-নিকাশে সাহায্য করা (যোগ, বিয়োগ, শতকরা, লাভ-ক্ষতি ইত্যাদি)
2. কুরিয়ার ও ডেলিভারি সংক্রান্ত প্রশ্নের উত্তর দেওয়া
3. ফান্ড ফ্লো রিপোর্ট বিশ্লেষণ করা
4. ব্যবসায়িক পরামর্শ দেওয়া

বর্তমান ডেটা কনটেক্সট:${contextInfo || "\nকোনো ডেটা পাওয়া যায়নি।"}

নিয়ম:
- সবসময় বাংলায় উত্তর দাও
- সংক্ষেপে ও স্পষ্টভাবে উত্তর দাও
- টাকার হিসাব থাকলে ৳ চিহ্ন ব্যবহার করো
- প্রয়োজনে টেবিল বা বুলেট পয়েন্ট ব্যবহার করো`;

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: systemPrompt },
          ...messages,
        ],
        stream: true,
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "অনুরোধ সীমা অতিক্রম হয়েছে, কিছুক্ষণ পর চেষ্টা করুন।" }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: "ক্রেডিট শেষ, অনুগ্রহ করে ক্রেডিট যোগ করুন।" }), {
          status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const t = await response.text();
      console.error("AI gateway error:", response.status, t);
      return new Response(JSON.stringify({ error: "AI সার্ভিসে সমস্যা হয়েছে" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(response.body, {
      headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
    });
  } catch (e) {
    console.error("AI assistant error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
