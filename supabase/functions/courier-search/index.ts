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

interface SearchResponse {
  pathao: CourierResult;
  steadfast: CourierResult;
  totalSummary: CourierResult;
}

async function searchPathaoViaHoorin(phone: string): Promise<CourierResult> {
  const apiKey = Deno.env.get("HOORIN_API_KEY");
  if (!apiKey) throw new Error("HOORIN_API_KEY not configured");

  const res = await fetch(
    `https://dash.hoorin.com/api/courier/api?apiKey=${encodeURIComponent(apiKey)}&searchTerm=${encodeURIComponent(phone)}`
  );

  console.log(`Hoorin courier status: ${res.status}`);
  const data = res.ok ? await res.json() : {};
  console.log("Hoorin response:", JSON.stringify(data));

  const pathaoRaw = data?.Summaries?.Pathao || {};

  return {
    total: Number(pathaoRaw["Total Delivery"] || pathaoRaw["Total Parcels"] || 0),
    delivered: Number(pathaoRaw["Successful Delivery"] || pathaoRaw["Delivered Parcels"] || 0),
    returned: Number(pathaoRaw["Canceled Delivery"] || pathaoRaw["Canceled Parcels"] || 0),
  };
}

async function searchSteadfast(phone: string): Promise<CourierResult> {
  const apiKey = Deno.env.get("STEADFAST_API_KEY");
  const secretKey = Deno.env.get("STEADFAST_SECRET_KEY");
  if (!apiKey || !secretKey) throw new Error("Steadfast API keys not configured");

  // Use Steadfast fraud check / status endpoint to get delivery stats by phone
  const res = await fetch(
    `https://portal.packzy.com/api/v1/fraud_check/${encodeURIComponent(phone)}`,
    {
      headers: {
        "Api-Key": apiKey,
        "Secret-Key": secretKey,
        "Content-Type": "application/json",
      },
    }
  );

  console.log(`Steadfast API status: ${res.status}`);
  const data = res.ok ? await res.json() : {};
  console.log("Steadfast response:", JSON.stringify(data));

  const totalParcels = Number(data?.total_parcels || data?.total_parcel || 0);
  const totalDelivered = Number(data?.total_delivered || data?.delivery_count || 0);
  const totalCancelled = Number(data?.total_cancelled || data?.total_return || 0);

  return {
    total: totalParcels || (totalDelivered + totalCancelled),
    delivered: totalDelivered,
    returned: totalCancelled,
  };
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

    const [pathao, steadfast] = await Promise.all([
      searchPathaoViaHoorin(phone),
      searchSteadfast(phone),
    ]);

    const totalSummary: CourierResult = {
      total: pathao.total + steadfast.total,
      delivered: pathao.delivered + steadfast.delivered,
      returned: pathao.returned + steadfast.returned,
    };

    const result: SearchResponse = { pathao, steadfast, totalSummary };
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
