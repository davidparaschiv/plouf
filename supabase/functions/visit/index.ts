const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Cache-Control": "no-store",
};

Deno.serve(async (request: Request): Promise<Response> => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "GET") {
    return new Response(null, { status: 405, headers: { ...headers, Allow: "GET, OPTIONS" } });
  }

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const secretKeys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    const key = secretKeys.default ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !key) throw new Error("Missing Supabase connection settings.");

    const rpcHeaders = new Headers({ apikey: key, "Content-Type": "application/json" });
    if (!secretKeys.default) rpcHeaders.set("Authorization", `Bearer ${key}`);
    const response = await fetch(new URL("/rest/v1/rpc/increment_visit", url), {
      method: "POST",
      headers: rpcHeaders,
      body: "{}",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error(`Visit counter RPC returned HTTP ${response.status}.`);

    return new Response(null, { status: 200, headers });
  } catch (error) {
    console.error("Could not increment visit counter.", error);
    return new Response(null, { status: 500, headers });
  }
});
