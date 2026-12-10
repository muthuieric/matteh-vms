import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { detectImpossibleTravel, type SessionLocation } from "@/lib/security/geo-travel";

function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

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

function toGeoSession(s: SessionLocation): { lat: number; lng: number; timestamp: number; country?: string } {
  return {
    lat: s.latitude ?? 0,
    lng: s.longitude ?? 0,
    timestamp: new Date(s.created_at).getTime(),
    country: s.country || undefined,
  };
}

export async function POST(request: Request) {
  try {
    const authHeader = request.headers.get("authorization");
    const token = authHeader ? authHeader.replace(/^Bearer\s+/i, "") : null;

    if (!token) {
      return NextResponse.json({ error: "Missing Authorization header" }, { status: 401 });
    }

    const supabaseAdmin = getSupabaseAdmin();
    const { data: authData, error: authError } = await supabaseAdmin.auth.getUser(token);
    if (authError || !authData?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const authenticatedUserId = authData.user.id;

    // Only the authenticated user's own sessions may be recorded.
    const targetUserId = authenticatedUserId;
    if (!targetUserId) {
      return NextResponse.json({ error: "Unauthorized session recording" }, { status: 401 });
    }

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

    const checkResult = detectImpossibleTravel(
      previousSession ? toGeoSession(previousSession as { country: string | null; city: string | null; latitude: number | null; longitude: number | null; created_at: string }) : toGeoSession(currentSession),
      toGeoSession(currentSession)
    );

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

      try {
        await supabaseAdmin
          .from("profiles")
          .update({
            is_compromised: true,
            must_change_password: true,
          })
          .eq("id", targetUserId);
      } catch (profileUpdateErr) {
        console.warn("Could not set is_compromised on profile:", profileUpdateErr);
      }

      try {
        await supabaseAdmin.from("audit_logs").insert([
          {
            user_id: targetUserId,
            action: "IMPOSSIBLE_TRAVEL_DETECTED",
            details: checkResult.reasons.join("; "),
            ip_address: ipAddress,
            created_at: new Date().toISOString(),
          },
        ]);
      } catch {
        // Audit log insert optional
      }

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
    console.error("Error in record-session API:", error);
    return NextResponse.json({ error: "Session recording failed" }, { status: 500 });
  }
}