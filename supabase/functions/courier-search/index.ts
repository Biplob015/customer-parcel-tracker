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
    throw new Error("Pathao auth failed: Invalid JSON");
  }
  
  if (!data.access_token) {
    console.error("Pathao token error response:", data);
    throw new Error("Pathao auth failed: No access token");
  }
  return data.access_token;
}

async function searchPathaoViaFraudBD(phone: string): Promise<CourierResult> {
  const apiKey = Deno.env.get("FRAUDBD_API_KEY");
  if (!apiKey) {
    console.log("FRAUDBD_API_KEY not set, trying direct Pathao API");
    return searchPathaoDirect(phone);
  }

  try {
    const res = await fetch("https://fraudbd.com/api/check-courier-info/pathao", {
      method: "POST",
      headers: { "Content-Type": "application/json", "api_key": apiKey },
      body: JSON.stringify({ phone_number: phone }),
    });

    console.log(`FraudBD Pathao status: ${res.status}`);
    if (res.status !== 200) {
      const text = await res.text();
      console.error("FraudBD error:", text);
      return searchPathaoDirect(phone);
    }

    const data = await res.json();
    console.log("FraudBD Pathao response:", JSON.stringify(data));

    const pathaoData = data?.data?.Summaries?.Pathao || data?.data || {};
    const total = Number(pathaoData?.total || 0);
    const delivered = Number(pathaoData?.success || pathaoData?.delivered || 0);
    const returned = Number(pathaoData?.cancel || pathaoData?.cancelled || 0);
    const riskLevel = pathaoData?.risk_level || "";
    const rating = pathaoData?.customer_rating || "";
    const message = pathaoData?.message || "";

    const fraud_reports: string[] = [];
    if (riskLevel === "high" || riskLevel === "very_high") {
      fraud_reports.push(message || `ঝুঁকিপূর্ণ কাস্টমার - Risk: ${riskLevel}`);
    }

    return { parcels: [], total, delivered, returned, fraud_reports };
  } catch (e) {
    console.error("FraudBD error:", e);
    return searchPathaoDirect(phone);
  }
}

async function searchPathaoDirect(phone: string): Promise<CourierResult> {
  try {
    const token = await getPathaoToken();
    let total = 0, delivered = 0, returned = 0;

    const successRes = await fetch(
      `https://api-hermes.pathao.com/aladdin/api/v1/user-success-rate`,
      { 
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ phone })
      }
    );
    
    if (successRes.status === 200) {
      const summary = await successRes.json();
      if (!summary?.error) {
        delivered = Number(summary?.delivered || summary?.data?.delivered || 0);
        returned = Number(summary?.cancelled || summary?.data?.cancelled || 0);
        total = Number(summary?.total_orders || summary?.data?.total_orders || (delivered + returned));
      }
    }

    return { parcels: [], total, delivered, returned, fraud_reports: [] };
  } catch (e) {
    console.error("Pathao direct error:", e);
    return { parcels: [], total: 0, delivered: 0, returned: 0, fraud_reports: [] };
  }
}

async function searchSteadfast(phone: string): Promise<CourierResult> {
  const domains = ["https://portal.steadfast.com.bd/api/v1", "https://portal.packzy.com/api/v1"];
  const apiKey = Deno.env.get("STEADFAST_API_KEY");
  const secretKey = Deno.env.get("STEADFAST_SECRET_KEY");

  if (!apiKey || !secretKey) return { parcels: [], total: 0, delivered: 0, returned: 0, fraud_reports: [] };

  let total = 0, delivered = 0, returned = 0, parcels: ParcelItem[] = [], fraud_reports: string[] = [];

  // Try different headers as some sources suggest X- prefixed keys
  const headerVariants = [
    { "Api-Key": apiKey, "Secret-Key": secretKey },
    { "X-Api-Key": apiKey, "X-Secret-Key": secretKey },
    { "X-Steadfast-Api-Key": apiKey, "X-Steadfast-Secret-Key": secretKey }
  ];

  for (const domain of domains) {
    for (const headers of headerVariants) {
      try {
        // 1. Fraud check (often returns customer summary)
        const fraudRes = await fetch(`${domain}/fraud_check/${encodeURIComponent(phone)}`, {
          headers: { ...headers, "Content-Type": "application/json" }
        });
        if (fraudRes.status === 200) {
          const fraudData = await fraudRes.json();
          console.log(`Steadfast fraud data (${domain}):`, JSON.stringify(fraudData));
          total = Number(fraudData?.total_parcels || fraudData?.total_parcel || fraudData?.total_orders || 0);
          delivered = Number(fraudData?.total_delivered || fraudData?.delivered || 0);
          returned = Number(fraudData?.total_cancelled || fraudData?.total_returned || fraudData?.returned || 0);
          if (fraudData?.fraud_status || fraudData?.total_fraud_reports?.length > 0) {
            fraud_reports.push(fraudData.message || `প্রতারণার ঝুঁকি: ${returned} রিটার্ন, ${delivered} ডেলিভারি`);
          }
        }

        // 2. Status by phone
        const statusRes = await fetch(`${domain}/status_by_phone/${encodeURIComponent(phone)}`, {
          headers: { ...headers, "Content-Type": "application/json" }
        });
        if (statusRes.status === 200) {
          const data = await statusRes.json();
          const orders = data?.data || data || [];
          if (Array.isArray(orders) && orders.length > 0) {
            parcels = orders.map((o: any) => ({
              id: String(o.consignment_id || o.tracking_code || o.id || ""),
              status: o.delivery_status || o.status || "Unknown",
              date: o.created_at || o.updated_at || "",
              amount: Number(o.cod_amount || o.amount || 0),
              invoice: o.invoice || "",
            }));
            total = parcels.length;
            delivered = parcels.filter(p => p.status.toLowerCase().includes("deliver")).length;
            returned = parcels.filter(p => p.status.toLowerCase().includes("return") || p.status.toLowerCase().includes("cancel")).length;
          }
        }
        
        if (total > 0 || fraud_reports.length > 0) break; // Success
      } catch (_) {}
    }
    if (total > 0 || fraud_reports.length > 0) break; // Success
  }

  return { parcels, total, delivered, returned, fraud_reports };
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const { phone } = await req.json();
    if (!phone || !/^01[3-9]\d{8}$/.test(phone)) {
      return new Response(JSON.stringify({ error: "সঠিক ফোন নম্বর দিন" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    const [pathao, steadfast] = await Promise.all([searchPathaoViaFraudBD(phone), searchSteadfast(phone)]);
    return new Response(JSON.stringify({ pathao, steadfast }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  } catch (e) {
    console.error("Function error:", e);
    return new Response(JSON.stringify({ error: "সার্ভারে সমস্যা হয়েছে" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }
});
