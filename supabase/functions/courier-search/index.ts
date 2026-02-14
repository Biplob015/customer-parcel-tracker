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
  redx: CourierResult;
  totalSummary: CourierResult;
}

async function searchViaHoorin(phone: string): Promise<SearchResponse> {
  const apiKey = Deno.env.get("HOORIN_API_KEY");
  if (!apiKey) throw new Error("HOORIN_API_KEY not configured");

  const [courierRes, sheetRes] = await Promise.all([
    fetch(`https://dash.hoorin.com/api/courier/api?apiKey=${encodeURIComponent(apiKey)}&searchTerm=${encodeURIComponent(phone)}`),
    fetch(`https://dash.hoorin.com/api/courier/sheet?apiKey=${encodeURIComponent(apiKey)}&searchTerm=${encodeURIComponent(phone)}`),
  ]);

  console.log(`Hoorin courier status: ${courierRes.status}, sheet status: ${sheetRes.status}`);

  const courierData = courierRes.ok ? await courierRes.json() : {};
  const sheetData = sheetRes.ok ? await sheetRes.json() : {};

  console.log("Hoorin courier response:", JSON.stringify(courierData));
  console.log("Hoorin sheet response:", JSON.stringify(sheetData));

  const summaries = courierData?.Summaries || {};

  const pathaoRaw = summaries?.Pathao || {};
  const steadfastRaw = summaries?.Steadfast || {};
  const redxRaw = summaries?.RedX || {};

  const pathao: CourierResult = {
    total: Number(pathaoRaw["Total Delivery"] || pathaoRaw["Total Parcels"] || 0),
    delivered: Number(pathaoRaw["Successful Delivery"] || pathaoRaw["Delivered Parcels"] || 0),
    returned: Number(pathaoRaw["Canceled Delivery"] || pathaoRaw["Canceled Parcels"] || 0),
  };

  const steadfast: CourierResult = {
    total: Number(steadfastRaw["Total Parcels"] || 0),
    delivered: Number(steadfastRaw["Delivered Parcels"] || 0),
    returned: Number(steadfastRaw["Canceled Parcels"] || 0),
  };

  const redx: CourierResult = {
    total: Number(redxRaw["Total Parcels"] || 0),
    delivered: Number(redxRaw["Delivered Parcels"] || 0),
    returned: Number(redxRaw["Canceled Parcels"] || 0),
  };

  const totalRaw = sheetData?.totalSummary || {};
  const totalSummary: CourierResult = {
    total: Number(totalRaw["Total Parcels"] || 0),
    delivered: Number(totalRaw["Delivered Parcels"] || 0),
    returned: Number(totalRaw["Canceled Parcels"] || 0),
  };

  return { pathao, steadfast, redx, totalSummary };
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
    const result = await searchViaHoorin(phone);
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
