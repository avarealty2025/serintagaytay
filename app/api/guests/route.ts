import { NextRequest, NextResponse } from "next/server";
import { getGuests } from "../../../src/data/db.ts";

export async function GET(req: NextRequest) {
  const session = req.cookies.get("serin_admin")?.value;
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const guests = await getGuests();
  return NextResponse.json(guests);
}
