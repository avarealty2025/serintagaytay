import { NextRequest, NextResponse } from "next/server";
import { getBookings, createBooking, logAudit } from "../../../src/data/db.ts";
import { isSupabaseConfigured, getSupabaseAdmin } from "../../../src/lib/supabase.ts";
import { getUnitsFromDb } from "../../../src/data/units-server.ts";
import { nightsBetween } from "../../../src/lib/dates.ts";
import { formatPHP } from "../../../src/lib/pricing.ts";
import { sendEmail, bookingRequestHtml, bookingReceivedHtml } from "../../../src/lib/email.ts";

export async function GET(req: NextRequest) {
  const session = req.cookies.get("serin_admin")?.value;
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { bookings, problems } = await getBookings();
  return NextResponse.json({ bookings, problems });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { unitId, guestName, guestEmail, guestPhone, checkIn, checkOut, guests, source, grossAmount, notes, proofPath, guestList, paymentType, amountPaid, promoCodeId, discountAmount, parkingFee, parkingFeeType } = body;
  if (!unitId || !guestName || !checkIn || !checkOut) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }
  const result = await createBooking({
    unitId,
    guestName,
    guestEmail: guestEmail || "",
    guestPhone,
    checkIn,
    checkOut,
    guests: Number(guests) || 2,
    source: source || "direct",
    grossAmount: Number(grossAmount) || 0,
    notes,
    proofPath,
    guestList: Array.isArray(guestList) ? guestList.filter((g: string) => g.trim()) : [],
    paymentType: paymentType || "reservation",
    amountPaid: Number(amountPaid) || 0,
    promoCodeId: promoCodeId || undefined,
    discountAmount: Number(discountAmount) || 0,
    parkingFee: Number(parkingFee) || 0,
    parkingFeeType: parkingFeeType || "one_time",
  });
  if (result.error) return NextResponse.json({ error: result.error }, { status: 500 });
  await logAudit({ entity: "bookings", entityId: result.id!, action: "insert", after: body });

  if (promoCodeId && isSupabaseConfigured) {
    const sb = getSupabaseAdmin();
    const { data: pc } = await sb.from("promo_codes").select("current_uses").eq("id", promoCodeId).single();
    if (pc) {
      await sb.from("promo_codes").update({ current_uses: (pc.current_uses || 0) + 1 }).eq("id", promoCodeId);
    }
  }

  const dbUnits = await getUnitsFromDb();
  const unit = dbUnits.find((u) => u.id === unitId);
  let nights = 0;
  try { nights = nightsBetween(checkIn, checkOut); } catch { /* skip */ }
  const unitLabel = unit
    ? `${unit.tower}-${unit.code} ${unit.buildingId === "west" ? "Serin West" : "Serin East"}`
    : unitId;
  const gross = Number(grossAmount) || 0;
  const paid = Number(amountPaid) || 0;
  const bal = Math.max(0, gross - paid);
  const totalAmount = gross ? formatPHP(gross) : "TBD";

  const adminEmail = process.env.ADMIN_EMAIL || "avarealty2025@gmail.com";
  const emailData = {
    guestName,
    guestEmail: guestEmail || "",
    guestPhone,
    unitLabel,
    checkIn,
    checkOut,
    nights,
    guests: Number(guests) || 2,
    totalAmount,
    amountPaid: formatPHP(paid),
    balance: formatPHP(bal),
    bookingId: result.id!,
    paymentType: (paymentType || "reservation") as "reservation" | "full",
    checkinInstructions: unit?.checkinInstructions || "",
  };

  const emailResults: { admin?: string; guest?: string } = {};

  try {
    const adminResult = await sendEmail({
      to: adminEmail,
      subject: `New Booking Request: ${guestName} — ${unitLabel} (${checkIn})`,
      html: bookingRequestHtml(emailData),
    });
    if (!adminResult.ok) emailResults.admin = adminResult.error;
  } catch (e) {
    emailResults.admin = e instanceof Error ? e.message : "failed";
  }

  if (guestEmail) {
    try {
      const guestResult = await sendEmail({
        to: guestEmail,
        subject: `Booking Received — ${unitLabel} (${checkIn} to ${checkOut})`,
        html: bookingReceivedHtml(emailData),
      });
      if (!guestResult.ok) emailResults.guest = guestResult.error;
    } catch (e) {
      emailResults.guest = e instanceof Error ? e.message : "failed";
    }
  }

  return NextResponse.json({ id: result.id, emailErrors: Object.keys(emailResults).length ? emailResults : undefined });
}
