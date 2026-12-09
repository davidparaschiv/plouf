type RoomType = "v1" | "v3";
type Payload = Record<string, unknown>;

class RequestError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

function json(data: unknown, status: number) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

function object(value: unknown): value is Payload {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function required(payload: Payload, field: string): string {
  const value = payload[field];
  if (typeof value !== "string" || !value.trim()) {
    throw new RequestError(400, `Provide ${field}.`);
  }
  return value;
}

function questions(payload: Payload): unknown[] {
  if (!Array.isArray(payload.questions) || !payload.questions.length) {
    throw new RequestError(400, "Provide at least one question.");
  }
  return payload.questions;
}

function v1Params(payload: Payload) {
  const theme = required(payload, "theme");
  if (!["forest", "christmas", "underwater", "jungle"].includes(theme)) {
    throw new RequestError(400, "Choose a supported theme.");
  }
  return {
    p_theme: theme,
    p_password: required(payload, "password"),
    p_questions: questions(payload),
  };
}

function v3Params(payload: Payload) {
  const classroom = payload.classroom;
  const preset = payload.preset;
  if (!object(classroom) || !object(preset)) {
    throw new RequestError(400, "Provide classroom and preset objects.");
  }
  const classroomId = classroom.id == null ? null : required(classroom, "id");
  const presetId = preset.id == null ? null : required(preset, "id");
  return {
    p_classroom: classroomId,
    p_classroom_name: classroomId ? null : required(classroom, "name"),
    p_preset: presetId,
    p_preset_name: presetId ? null : required(preset, "name"),
    p_questions: presetId ? null : questions(preset),
  };
}

async function supabaseRequest(path: string, body: unknown, token?: string) {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_ANON_KEY");
  if (!url || !key) throw new RequestError(503, "Supabase is not configured.");

  const headers = new Headers({ apikey: key, "Content-Type": "application/json" });
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(`${url.replace(/\/$/, "")}${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  const result = await response.json();
  if (response.ok) return result;
  if (result?.code === "P0001" && typeof result.message === "string") {
    throw new RequestError(400, result.message);
  }
  if (result?.code === "22P02") throw new RequestError(400, "Provide valid IDs.");
  if (response.status === 429) throw new RequestError(429, "Too many requests. Try again later.");
  throw new RequestError(502, "Supabase could not complete the request.");
}

async function matchesSecret(expected: string, provided: string) {
  const encoder = new TextEncoder();
  const algorithm = { name: "HMAC", hash: "SHA-256" };
  const expectedKey = await crypto.subtle.importKey("raw", encoder.encode(expected), algorithm, false, ["verify"]);
  const providedKey = await crypto.subtle.importKey("raw", encoder.encode(provided), algorithm, false, ["sign"]);
  const message = encoder.encode("plouf-room-import");
  const signature = await crypto.subtle.sign("HMAC", providedKey, message);
  return crypto.subtle.verify("HMAC", expectedKey, signature, message);
}

export function createRoomHandler(type: RoomType) {
  return async (request: Request): Promise<Response> => {
    if (request.method !== "POST") {
      return new Response(null, { status: 405, headers: { Allow: "POST" } });
    }
    const secret = Deno.env.get("PLOUF_ROOM_IMPORT_SECRET");
    if (!secret || secret.length < 32) return json({ error: "Endpoint is not configured." }, 503);

    try {
      const providedSecret = request.headers.get("X-Plouf-Import-Secret");
      if (!providedSecret || !await matchesSecret(secret, providedSecret)) {
        return json({ error: "Unauthorized." }, 401);
      }
      const payload = await request.json().catch(() => null);
      if (!object(payload)) {
        throw new RequestError(400, "Provide a JSON object.");
      }
      const params = type === "v1" ? v1Params(payload) : v3Params(payload);
      const workspace = type === "v3"
        ? { name: required(payload, "workspace_name"), password: required(payload, "workspace_password") }
        : null;

      // Room creation and workspace access rely on auth.uid() in the existing RPCs.
      const session = await supabaseRequest("/auth/v1/signup", { data: {} });
      const token = session?.access_token;
      if (typeof token !== "string") throw new RequestError(502, "Could not start an import session.");

      let roomId;
      if (workspace) {
        const access = await supabaseRequest("/rest/v1/rpc/access_workspace_v3", {
          p_name: workspace.name,
          p_password: workspace.password,
          p_create: false,
        }, token);
        roomId = await supabaseRequest("/rest/v1/rpc/import_room_v3", {
          ...params,
          p_workspace: access.id,
        }, token);
      } else {
        roomId = await supabaseRequest("/rest/v1/rpc/create_room", params, token);
      }

      if (typeof roomId !== "string" || !/^PID-\d+$/.test(roomId)) {
        throw new RequestError(502, "Supabase did not return a room ID.");
      }
      return json({ room_id: roomId }, 201);
    } catch (error) {
      if (type === "v3" && error instanceof RequestError && error.message === "This preset name is already used.") {
        return json({
          error: "The preset exists. You can go to workspace->select classroom->preset select->create room (it takes 2 seconds)",
        }, 409);
      }
      if (error instanceof RequestError) return json({ error: error.message }, error.status);
      return json({ error: "Could not complete the room import." }, 502);
    }
  };
}
