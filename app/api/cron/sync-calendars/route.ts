import { NextRequest, NextResponse } from "next/server";
import { getChannelConfigs } from "../../../../src/data/channels.ts";
import { parseICal, detectSource } from "../../../../src/lib/ical.ts";
import { isSupabaseConfigured, getSupabaseAdmin } from "../../../../src/lib/supabase.ts";

export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isSupabaseConfigured) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 500 });
  }

  const sb = getSupabaseAdmin();
  const { data: units } = await sb
    .from("units")
    .select("id, tower, code, buildings!inner(name)")
    .is("deleted_at", null)
    .eq("active", true);

  const slugToUuid = new Map<string, string>();
  if (units) {
    for (const u of units) {
      const bRaw = u.buildings as unknown as { name: string } | { name: string }[];
      const bName = Array.isArray(bRaw) ? bRaw[0]!.name : bRaw.name;
      const slug = bName.replace("Serin ", "").toLowerCase();
      slugToUuid.set(`${slug}-${u.tower}-${u.code}`, u.id);
    }
  }

  const today = new Date().toISOString().slice(0, 10);

  const configs = await getChannelConfigs();
  let blocked = 0;
  let skipped = 0;
  const errors: string[] = [];

  for (const config of configs) {
    for (const cal of config.calendars) {
      if (!cal.enabled || !cal.icalUrl) continue;

      let icalText: string;
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 15000);
        const res = await fetch(cal.icalUrl.trim(), { signal: controller.signal });
        clearTimeout(timeout);
        if (!res.ok) {
          errors.push(`${config.unitId} ${cal.platform}: HTTP ${res.status}`);
          continue;
        }
        icalText = await res.text();
      } catch {
        errors.push(`${config.unitId} ${cal.platform}: fetch failed`);
        continue;
      }

      const events = parseICal(icalText);
      const source = detectSource(cal.icalUrl, "");
      const unitUuid = slugToUuid.get(config.unitId);
      if (!unitUuid) continue;

      for (const event of events) {
        if (!event.dtStart || !event.dtEnd) continue;
        if (event.dtEnd <= today) {
          skipped++;
          continue;
        }

        const externalId = `ical:${source}:${event.uid}`;

        const { data: existing } = await sb
          .from("bookings")
          .select("id")
          .eq("external_id", externalId)
          .maybeSingle();

        if (existing) {
          skipped++;
          continue;
        }

        const { data: overlap } = await sb
          .from("bookings")
          .select("id")
          .eq("unit_id", unitUuid)
          .lt("check_in", event.dtEnd)
          .gt("check_out", event.dtStart)
          .not("status", "in", '("cancelled","expired","no_show","payment_rejected")')
          .is("deleted_at", null)
          .limit(1);

        if (overlap && overlap.length > 0) {
          skipped++;
          continue;
        }

        const { error: insertErr } = await sb.from("bookings").insert({
          unit_id: unitUuid,
          source: "block",
          check_in: event.dtStart,
          check_out: event.dtEnd,
          guests_count: 1,
          status: "blocked",
          gross_amount: 0,
          notes: `Auto-blocked from ${cal.platform} (${event.summary || "Not available"})`,
          external_id: externalId,
          payment_type: "full",
          amount_paid: 0,
          guest_list: [],
        });

        if (insertErr) {
          if (!insertErr.message?.includes("bookings_no_overlap")) {
            errors.push(`${config.unitId}: ${insertErr.message}`);
          }
          skipped++;
        } else {
          blocked++;
        }
      }
    }
  }

  return NextResponse.json({
    ok: true,
    blocked,
    skipped,
    calendarsChecked: configs.reduce((n, c) => n + c.calendars.filter((x) => x.enabled).length, 0),
    errors: errors.length > 0 ? errors : undefined,
    ts: new Date().toISOString(),
  });
}
