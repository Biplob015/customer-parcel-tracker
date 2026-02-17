import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

interface CourierResult {
  total: number;
  delivered: number;
  returned: number;
}

interface BdCourierData {
  couriers: Array<{ name: string; logo: string; status: string; total_parcel?: number; success_parcel?: number; cancel_parcel?: number }>;
}

interface SearchResponse {
  pathao: CourierResult;
  steadfast: CourierResult;
  bdcourier: BdCourierData | null;
  totalSummary: CourierResult;
}

async function searchPathaoViaHoorin(phone: string): Promise<CourierResult> {
  const apiKey = Deno.env.get("HOORIN_API_KEY");
  if (!apiKey) return { total: 0, delivered: 0, returned: 0 };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(
      `https://dash.hoorin.com/api/courier/api?apiKey=${encodeURIComponent(apiKey)}&searchTerm=${encodeURIComponent(phone)}`,
      { signal: controller.signal }
    );
    clearTimeout(timeout);
    if (!res.ok) return { total: 0, delivered: 0, returned: 0 };
    const data = await res.json();
    const p = data?.Summaries?.Pathao || {};
    return {
      total: Number(p["Total Delivery"] || p["Total Parcels"] || 0),
      delivered: Number(p["Successful Delivery"] || p["Delivered Parcels"] || 0),
      returned: Number(p["Canceled Delivery"] || p["Canceled Parcels"] || 0),
    };
  } catch {
    clearTimeout(timeout);
    return { total: 0, delivered: 0, returned: 0 };
  }
}

async function searchSteadfast(phone: string): Promise<CourierResult> {
  const apiKey = Deno.env.get("STEADFAST_API_KEY");
  const secretKey = Deno.env.get("STEADFAST_SECRET_KEY");
  if (!apiKey || !secretKey) return { total: 0, delivered: 0, returned: 0 };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(
      `https://portal.packzy.com/api/v1/fraud_check/${encodeURIComponent(phone)}`,
      {
        headers: { "Api-Key": apiKey, "Secret-Key": secretKey, "Content-Type": "application/json" },
        signal: controller.signal,
      }
    );
    clearTimeout(timeout);
    if (!res.ok) return { total: 0, delivered: 0, returned: 0 };
    const data = await res.json();
    const totalDelivered = Number(data?.total_delivered || data?.delivery_count || 0);
    const totalCancelled = Number(data?.total_cancelled || data?.total_return || 0);
    const totalParcels = Number(data?.total_parcels || data?.total_parcel || 0) || (totalDelivered + totalCancelled);
    return { total: totalParcels, delivered: totalDelivered, returned: totalCancelled };
  } catch {
    clearTimeout(timeout);
    return { total: 0, delivered: 0, returned: 0 };
  }
}

async function searchBdCourier(phone: string): Promise<BdCourierData | null> {
  const apiKey = Deno.env.get("BDCOURIER_API_KEY");
  if (!apiKey) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch("https://api.bdcourier.com/courier-check", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ phone }),
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.status === "success" && data?.data?.couriers) {
      return { couriers: data.data.couriers };
    }
    return null;
  } catch {
    clearTimeout(timeout);
    return null;
  }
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

    const [pathao, steadfast, bdcourier] = await Promise.all([
      searchPathaoViaHoorin(phone),
      searchSteadfast(phone),
      searchBdCourier(phone),
    ]);

    const totalSummary: CourierResult = {
      total: pathao.total + steadfast.total,
      delivered: pathao.delivered + steadfast.delivered,
      returned: pathao.returned + steadfast.returned,
    };

    const result: SearchResponse = { pathao, steadfast, bdcourier, totalSummary };
    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  } catch (e) {
    console.error("Function error:", e);
    return new Response(JSON.stringify({ error: "সার্ভারে সমস্যা হয়েছে" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }
});
