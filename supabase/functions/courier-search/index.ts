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

// In-memory cache (5 min TTL)
const cache = new Map<string, { data: SearchResponse; ts: number }>();
const CACHE_TTL = 5 * 60 * 1000;
const TIMEOUT = 2000;
const HOORIN_TIMEOUT = 4000;

// Fraud check counter - tracks BD Courier API usage for rotation
let fraudCheckCounter = 0;
const BD_COURIER_KEY_LIMIT = 100; // Each BD Courier key handles 100 searches

async function searchPathaoViaHoorin(phone: string): Promise<CourierResult> {
  const apiKey = Deno.env.get("HOORIN_API_KEY");
  if (!apiKey) return { total: 0, delivered: 0, returned: 0 };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), HOORIN_TIMEOUT);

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

async function trySteadfastKey(phone: string, apiKey: string, secretKey: string): Promise<CourierResult | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT);
  try {
    const res = await fetch(
      `https://portal.packzy.com/api/v1/fraud_check/${encodeURIComponent(phone)}`,
      {
        headers: { "Api-Key": apiKey, "Secret-Key": secretKey, "Content-Type": "application/json" },
        signal: controller.signal,
      }
    );
    clearTimeout(timeout);
    if (!res.ok) return null;
    const data = await res.json();
    const totalDelivered = Number(data?.total_delivered || data?.delivery_count || 0);
    const totalCancelled = Number(data?.total_cancelled || data?.total_return || 0);
    const totalParcels = Number(data?.total_parcels || data?.total_parcel || 0) || (totalDelivered + totalCancelled);
    return { total: totalParcels, delivered: totalDelivered, returned: totalCancelled };
  } catch {
    clearTimeout(timeout);
    return null;
  }
}

async function searchSteadfast(phone: string): Promise<CourierResult> {
  const keys = [
    { api: Deno.env.get("STEADFAST_API_KEY"), secret: Deno.env.get("STEADFAST_SECRET_KEY") },
    { api: Deno.env.get("STEADFAST_API_KEY_2"), secret: Deno.env.get("STEADFAST_SECRET_KEY_2") },
    { api: Deno.env.get("STEADFAST_API_KEY_3"), secret: Deno.env.get("STEADFAST_SECRET_KEY_3") },
  ].filter(k => k.api && k.secret);

  for (const { api, secret } of keys) {
    const result = await trySteadfastKey(phone, api!, secret!);
    if (result && result.total > 0) return result;
  }
  // If all returned 0 or null, try first key result
  if (keys.length > 0) {
    const result = await trySteadfastKey(phone, keys[0].api!, keys[0].secret!);
    if (result) return result;
  }
  return { total: 0, delivered: 0, returned: 0 };
}

async function tryBdCourierKey(phone: string, apiKey: string): Promise<BdCourierData | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT);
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
    if (data?.status === "success" && data?.data) {
      const d = data.data;
      const couriers: BdCourierData["couriers"] = [];
      const courierKeys = ["pathao", "steadfast", "redx", "paperfly", "parceldex", "carrybee"];
      for (const key of courierKeys) {
        if (d[key]) {
          couriers.push({
            name: d[key].name || key,
            logo: d[key].logo || "",
            status: (d[key].total_parcel > 0) ? "active" : "inactive",
            total_parcel: Number(d[key].total_parcel || 0),
            success_parcel: Number(d[key].success_parcel || 0),
            cancel_parcel: Number(d[key].cancelled_parcel || 0),
          });
        }
      }
      return couriers.length > 0 ? { couriers } : null;
    }
    return null;
  } catch {
    clearTimeout(timeout);
    return null;
  }
}

async function searchBdCourier(phone: string): Promise<BdCourierData | null> {
  const keys = [
    Deno.env.get("BDCOURIER_API_KEY"),
    Deno.env.get("BDCOURIER_API_KEY_2"),
  ].filter(Boolean) as string[];

  for (const key of keys) {
    const result = await tryBdCourierKey(phone, key);
    if (result) return result;
  }
  return null;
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

    // Check cache
    const cached = cache.get(phone);
    if (cached && Date.now() - cached.ts < CACHE_TTL) {
      return new Response(JSON.stringify(cached.data), {
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    // Determine fraud check source based on counter
    // First 100: BD Courier Key 1, Next 100: BD Courier Key 2, After 200: Steadfast
    const currentCount = fraudCheckCounter;
    fraudCheckCounter++;

    let steadfast: CourierResult = { total: 0, delivered: 0, returned: 0 };
    let bdcourier: BdCourierData | null = null;
    let pathao: CourierResult = { total: 0, delivered: 0, returned: 0 };

    // Always fetch Pathao via Hoorin
    const pathaoPromise = searchPathaoViaHoorin(phone);

    if (currentCount < BD_COURIER_KEY_LIMIT) {
      // First 100 searches: use BD Courier API Key 1
      const bdKey1 = Deno.env.get("BDCOURIER_API_KEY");
      const [pathaoResult, bdResult] = await Promise.all([
        pathaoPromise,
        bdKey1 ? tryBdCourierKey(phone, bdKey1) : Promise.resolve(null),
      ]);
      pathao = pathaoResult;
      bdcourier = bdResult;

      // Extract Steadfast data from BD Courier response, fallback to Steadfast API if BD Courier failed
      if (bdcourier) {
        const bdSteadfast = bdcourier.couriers.find(c => c.name.toLowerCase().includes("steadfast"));
        if (bdSteadfast && (bdSteadfast.total_parcel || 0) > 0) {
          steadfast = {
            total: bdSteadfast.total_parcel || 0,
            delivered: bdSteadfast.success_parcel || 0,
            returned: bdSteadfast.cancel_parcel || 0,
          };
        }
      }
      // Fallback: BD Courier failed or no Steadfast data → use Steadfast API directly
      if (steadfast.total === 0) {
        steadfast = await searchSteadfast(phone);
      }
    } else if (currentCount < BD_COURIER_KEY_LIMIT * 2) {
      // Next 100 searches (100-199): use BD Courier API Key 2
      const bdKey2 = Deno.env.get("BDCOURIER_API_KEY_2");
      const [pathaoResult, bdResult] = await Promise.all([
        pathaoPromise,
        bdKey2 ? tryBdCourierKey(phone, bdKey2) : Promise.resolve(null),
      ]);
      pathao = pathaoResult;
      bdcourier = bdResult;

      // Extract Steadfast data from BD Courier response, fallback to Steadfast API if BD Courier failed
      if (bdcourier) {
        const bdSteadfast = bdcourier.couriers.find(c => c.name.toLowerCase().includes("steadfast"));
        if (bdSteadfast && (bdSteadfast.total_parcel || 0) > 0) {
          steadfast = {
            total: bdSteadfast.total_parcel || 0,
            delivered: bdSteadfast.success_parcel || 0,
            returned: bdSteadfast.cancel_parcel || 0,
          };
        }
      }
      // Fallback: BD Courier failed or no Steadfast data → use Steadfast API directly
      if (steadfast.total === 0) {
        steadfast = await searchSteadfast(phone);
      }
    } else {
      // After 200 searches: use Steadfast API directly
      const [pathaoResult, steadfastResult] = await Promise.all([
        pathaoPromise,
        searchSteadfast(phone),
      ]);
      pathao = pathaoResult;
      steadfast = steadfastResult;
    }

    // Fallback: if Steadfast still 0 and bdcourier has data
    if (steadfast.total === 0 && bdcourier) {
      const bdSteadfast = bdcourier.couriers.find(c => c.name.toLowerCase().includes("steadfast"));
      if (bdSteadfast && (bdSteadfast.total_parcel || 0) > 0) {
        steadfast = {
          total: bdSteadfast.total_parcel || 0,
          delivered: bdSteadfast.success_parcel || 0,
          returned: bdSteadfast.cancel_parcel || 0,
        };
      }
    }

    // Fallback: Pathao (Hoorin) ফেইল হলে BD Courier থেকে ডাটা নাও
    if (pathao.total === 0 && bdcourier) {
      const bdPathao = bdcourier.couriers.find(c => c.name.toLowerCase().includes("pathao"));
      if (bdPathao && (bdPathao.total_parcel || 0) > 0) {
        pathao.total = bdPathao.total_parcel || 0;
        pathao.delivered = bdPathao.success_parcel || 0;
        pathao.returned = bdPathao.cancel_parcel || 0;
      }
    }

    const totalSummary: CourierResult = {
      total: pathao.total + steadfast.total,
      delivered: pathao.delivered + steadfast.delivered,
      returned: pathao.returned + steadfast.returned,
    };

    const result: SearchResponse = { pathao, steadfast, bdcourier, totalSummary };

    // Store in cache
    cache.set(phone, { data: result, ts: Date.now() });
    // Evict old entries if cache grows too large
    if (cache.size > 500) {
      const now = Date.now();
      for (const [k, v] of cache) {
        if (now - v.ts > CACHE_TTL) cache.delete(k);
      }
    }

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
