import { createRoomHandler } from "../_shared/room-import.ts";

Deno.serve(createRoomHandler("v3"));
