import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { friendlyError } from "@/lib/errors";

export async function GET() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("export_my_data");
  if (error) return new NextResponse(friendlyError(error), { status: 403, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="carecircle-my-data-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}
