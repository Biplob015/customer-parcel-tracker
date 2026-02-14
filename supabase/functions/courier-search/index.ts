import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

interface ParcelItem {
  id: string;
  status: string;
  date: string;
  amount: number;
  invoice?: string;
}

interface CourierResult {
  parcels: ParcelItem[];
  total: number;
  delivered: number;
  returned: number;
  fraud_reports: string[];
}

async function getPathaoToken(): Promise<string> {
  const clientId = Deno.env.get("PATHAO_CLIENT_ID");
  const clientSecret = Deno.env.get("PATHAO_CLIENT_SECRET");
  const email = Deno.env.get("PATHAO_EMAIL");
  const password = Deno.env.get("PATHAO_PASSWORD");

  if (!clientId || !clientSecret || !email || !password) {
    throw new Error("Missing Pathao credentials");
  }

  const res = await fetch("https://api-hermes.pathao.com/aladdin/api/v1/issue-token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      username: email,
      password: password,
      grant_type: "password",
    }),
  });
  
  const text = await res.text();
  console.log(`Pathao token status: ${res.status}`);
  
  let data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    console.error("Pathao token parse error:", text);
    throw new Error("Pathao auth failed: Invalid JSON");
  }
  
  if (!data.access_token) {
    console.error("Pathao token error response:", data);
    throw new Error("Pathao auth failed: No access token");
  }
  return data.access_token;
}

async function searchPathao(phone: string): Promise<CourierResult> {
  try {
    const token = await getPathaoToken();

    const res = await fetch(
      `https://api-hermes.pathao.com/aladdin/api/v1/orders?phone=${encodeURIComponent(phone)}&per_page=100`,
      {
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      }
    );
    const data = await res.json();
    const orders = data?.data?.data || data?.data || [];

    const parcels: ParcelItem[] = Array.isArray(orders)
      ? orders.map((o: any) => ({
          id: String(o.consignment_id || o.order_id || o.id || ""),
          status: o.order_status || o.status || "Unknown",
          date: o.created_at || o.updated_at || "",
          amount: Number(o.cod_amount || o.amount_to_collect || 0),
          invoice: o.merchant_order_id || "",
        }))
      : [];

    const delivered = parcels.filter((p) =>
      p.status.toLowerCase().includes("deliver")
    ).length;
    const returned = parcels.filter(
      (p) => p.status.toLowerCase().includes("return") || p.status.toLowerCase().includes("cancel")
    ).length;

    return { parcels, total: parcels.length, delivered, returned, fraud_reports: [] };
  } catch (e) {
    console.error("Pathao search error:", e);
    return { parcels: [], total: 0, delivered: 0, returned: 0, fraud_reports: [] };
  }
}

async function searchSteadfast(phone: string): Promise<CourierResult> {
  try {
    const apiKey = Deno.env.get("STEADFAST_API_KEY");
    const secretKey = Deno.env.get("STEADFAST_SECRET_KEY");

    if (!apiKey || !secretKey) {
      console.error("Missing Steadfast credentials");
      return { parcels: [], total: 0, delivered: 0, returned: 0, fraud_reports: [] };
    }

    const res = await fetch(
      `https://portal.steadfast.com.bd/api/v1/status_by_phone/${encodeURIComponent(phone)}`,
      {
        headers: {
          "Api-Key": apiKey,
          "Secret-Key": secretKey,
          "Content-Type": "application/json",
        },
      }
    );
    
    const text = await res.text();
    console.log(`Steadfast status_by_phone status: ${res.status}`);
    
    let data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      console.error("Steadfast parse error:", text.substring(0, 500));
      return { parcels: [], total: 0, delivered: 0, returned: 0, fraud_reports: [] };
    }
    
    const orders = data?.data || data || [];

    const parcels: ParcelItem[] = Array.isArray(orders)
      ? orders.map((o: any) => ({
          id: String(o.consignment_id || o.tracking_code || o.id || ""),
          status: o.delivery_status || o.status || "Unknown",
          date: o.created_at || o.updated_at || "",
          amount: Number(o.cod_amount || o.amount || 0),
          invoice: o.invoice || "",
        }))
      : [];

    const delivered = parcels.filter((p) =>
      p.status.toLowerCase().includes("deliver")
    ).length;
    const returned = parcels.filter(
      (p) => p.status.toLowerCase().includes("return") || p.status.toLowerCase().includes("cancel")
    ).length;

    // Fraud check
    let fraud_reports: string[] = [];
    try {
      const fraudRes = await fetch(
        `https://portal.steadfast.com.bd/api/v1/fraud_check/${encodeURIComponent(phone)}`,
        {
          headers: { "Api-Key": apiKey, "Secret-Key": secretKey, "Content-Type": "application/json" },
        }
      );
      const fraudData = await fraudRes.json();
      if (fraudData?.fraud_status === true || fraudData?.is_fraud === true) {
        fraud_reports.push(fraudData.message || "ফ্রড হিসেবে চিহ্নিত");
      }
    } catch (_) {
      // ignore
    }

    return { parcels, total: parcels.length, delivered, returned, fraud_reports };
  } catch (e) {
    console.error("Steadfast search error:", e);
    return { parcels: [], total: 0, delivered: 0, returned: 0, fraud_reports: [] };
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { phone } = await req.json();

    if (!phone || !/^01[3-9]\d{8}$/.test(phone)) {
      return new Response(JSON.stringify({ error: "সঠিক ফোন নম্বর দিন" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const [pathao, steadfast] = await Promise.all([searchPathao(phone), searchSteadfast(phone)]);

    return new Response(JSON.stringify({ pathao, steadfast }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("Function error:", e);
    return new Response(JSON.stringify({ error: "সার্ভারে সমস্যা হয়েছে" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
