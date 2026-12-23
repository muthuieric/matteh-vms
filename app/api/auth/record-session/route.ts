import { NextResponse } from "next/server";
import { requireRequestAuth, apiErrorResponse } from "@/lib/api-auth";
import { logAudit } from "@/lib/audit-log";
import { detectImpossibleTravel, type SessionLocation } from "@/lib/security/geo-travel";

function parseGeoCoordinate(value: string | null): number | null {
  if (!value) return null;
  const num = parseFloat(value);
  return Number.isFinite(num) ? num : null;
}

function getClientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return headers.get("x-real-ip") || "unknown";
}

type LocatedSession = SessionLocation & { latitude: number; longitude: number };

function hasLocation(session: SessionLocation | null): session is LocatedSession {
  return session?.latitude != null && session?.longitude != null;
}

function toGeoSession(session: LocatedSession) {
  return {
    lat: session.latitude,
    lng: session.longitude,
    timestamp: new Date(session.created_at).getTime(),
    country: session.country || undefined,
  };
}

export async function POST(request: Request) {
  try {
    // Only the signed-in user's own sessions may be recorded.
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      skipAdminOtp: true,
      allowLockedCompany: true,
      allowPasswordChangeRequired: true,
    });
    const targetUserId = ctx.userId;

    const ipAddress = getClientIp(request.headers);
    const country = request.headers.get("x-vercel-ip-country") || request.headers.get("cf-ipcountry") || null;
    const city = request.headers.get("x-vercel-ip-city") || null;
    const latitude = parseGeoCoordinate(request.headers.get("x-vercel-ip-latitude"));
    const longitude = parseGeoCoordinate(request.headers.get("x-vercel-ip-longitude"));
    const userAgent = request.headers.get("user-agent") || "unknown";

    const currentSession: SessionLocation = {
      country,
      city,
      latitude,
      longitude,
      created_at: new Date().toISOString(),
    };

    const { data: previousSession } = await supabaseAdmin
      .from("user_sessions")
      .select("country, city, latitude, longitude, created_at")
      .eq("user_id", targetUserId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    // Without coordinates for both sessions there is nothing to compare, and a
    // guess could disable an innocent account.
    const checkResult =
      hasLocation(previousSession) && hasLocation(currentSession)
        ? detectImpossibleTravel(toGeoSession(previousSession), toGeoSession(currentSession))
        : { suspicious: false, reasons: [] };

    const { error: insertError } = await supabaseAdmin.from("user_sessions").insert([
      {
        user_id: targetUserId,
        ip_address: ipAddress,
        country: country || (ipAddress === "127.0.0.1" ? "Localhost" : "Unknown"),
        city: city || (ipAddress === "127.0.0.1" ? "Local Dev" : "Unknown"),
        latitude,
        longitude,
        user_agent: userAgent.slice(0, 500),
        is_suspicious: checkResult.suspicious,
        flag_reason: checkResult.suspicious ? checkResult.reasons.join("; ") : null,
      },
    ]);

    if (insertError) {
      console.warn("Could not insert user_session:", insertError.message);
    }

    if (checkResult.suspicious) {
      console.warn(`[SECURITY ALERT] Impossible travel detected for user ${targetUserId}:`, checkResult.reasons.join("; "));

      const { error: flagError } = await supabaseAdmin
        .from("profiles")
        .update({ is_compromised: true, must_change_password: true })
        .eq("id", targetUserId);
      if (flagError) throw flagError;

      await logAudit(supabaseAdmin, {
        company_id: ctx.companyId,
        actor_id: targetUserId,
        actor_role: ctx.role,
        action: "IMPOSSIBLE_TRAVEL_DETECTED",
        resource_type: "security",
        resource_id: targetUserId,
        metadata: { reasons: checkResult.reasons },
      });

      return NextResponse.json({
        success: true,
        compromised: true,
        flagReason: checkResult.reasons.join("; "),
      });
    }

    return NextResponse.json({
      success: true,
      compromised: false,
    });
  } catch (error) {
    return apiErrorResponse(error, "Session recording failed");
  }
}
