import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { friendlyError } from "@/lib/errors";

export async function GET(_: Request, { params }: { params: Promise<{ circleId: string }> }) {
  const { circleId } = await params;
  if (!z.uuid().safeParse(circleId).success) return new NextResponse("Not found", { status: 404 });
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("export_circle", { p_circle: circleId });
  if (error) return new NextResponse(friendlyError(error), { status: 403, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="carecircle-circle-export-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}
