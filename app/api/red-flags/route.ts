import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getAuthContextFromToken, getBearerToken, assertCompanyAccess } from '@/lib/api-auth';
import { encryptField, hashField } from '@/lib/crypto-fields';
import { isUuid } from '@/lib/validation';

async function authedCompany(request: Request): Promise<{ supabase: any; companyId: string } | { error: string; status: number }> {
  const token = getBearerToken(request);
  if (!token) {
    return { error: "Missing Authorization header", status: 401 };
  }
  const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
  const ctx = await getAuthContextFromToken(supabaseAdmin, token);
  if (!ctx) {
    return { error: "Unauthorized", status: 401 };
  }
  if (!ctx.companyId) {
    return { error: "Company context required", status: 403 };
  }
  return { supabase: supabaseAdmin, companyId: ctx.companyId };
}

export async function POST(request: Request) {
  try {
    const auth = await authedCompany(request);
    if ("error" in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const { supabase: supabaseAdmin, companyId } = auth;

    const body = await request.json();
    const { name, id_number, phone, vehicle_reg, reason, action, review_at, expires_at } = body;

    if (!name) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    const { data, error } = await supabaseAdmin
      .from('red_flags')
      .insert([{
        company_id: companyId,
        name,
        id_number,
        phone,
        vehicle_reg,
        reason,
        action: action || 'deny_entry',
        review_at: review_at || null,
        expires_at: expires_at || null,
        is_active: true,
        id_number_encrypted: id_number ? encryptField(id_number) : null,
        phone_encrypted: phone ? encryptField(phone) : null,
        vehicle_reg_encrypted: vehicle_reg ? encryptField(vehicle_reg) : null,
        id_number_hash: id_number ? hashField(id_number) : null,
        phone_hash: phone ? hashField(phone) : null,
        vehicle_reg_hash: vehicle_reg ? hashField(vehicle_reg) : null,
      }])
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ data });
  } catch (error: any) {
    console.error("API Route Error:", error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function GET(request: Request) {
  try {
    const auth = await authedCompany(request);
    if ("error" in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const { supabase: supabaseAdmin, companyId } = auth;

    const { searchParams } = new URL(request.url);
    const activeOnly = searchParams.get('active') === 'true';

    let query = supabaseAdmin
      .from('red_flags')
      .select('*')
      .eq('company_id', companyId)
      .order('created_at', { ascending: false });

    if (activeOnly) {
      query = query.eq('is_active', true);
    }

    const { data, error } = await query;

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    return NextResponse.json({ data });
  } catch (error: any) {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await authedCompany(request);
    if ("error" in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const { supabase: supabaseAdmin, companyId } = auth;

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Missing red flag id' }, { status: 400 });
    }

    if (!isUuid(id)) {
      return NextResponse.json({ error: 'Invalid red flag id' }, { status: 400 });
    }

    // Verify ownership before delete
    const { data: existing } = await supabaseAdmin
      .from('red_flags')
      .select('id, company_id')
      .eq('id', id)
      .single();

    if (!existing || existing.company_id !== companyId) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    const { error } = await supabaseAdmin.from('red_flags').delete().eq('id', id);

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}