import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { sendNewSupportTicketAlert, sendSupportTicketConfirmation, ADMIN_NOTIFICATION_EMAIL } from '@/lib/email';

export async function POST(request: Request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseKey) {
      return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseKey);
    const body = await request.json();
    const { company_id, subject, description, created_by } = body;

    if (!company_id || !subject || !description) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    const { data, error } = await supabaseAdmin
      .from('support_tickets')
      .insert([{ company_id, subject, description, created_by }])
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    // --- Send emails (non-blocking) ---
    try {
      // Get company name and submitter email
      const [companyRes, profileRes] = await Promise.all([
        supabaseAdmin.from("companies").select("name").eq("id", company_id).single(),
        supabaseAdmin.from("profiles").select("id, full_name").eq("id", created_by).single(),
      ]);

      const companyName = companyRes.data?.name || "Unknown Company";
      const submitterName = profileRes.data?.full_name || "User";
      const submitterId = profileRes.data?.id || created_by;

      // Get submitter email from auth
      const { data: authUsers } = await supabaseAdmin.auth.admin.listUsers({
        page: 1,
        perPage: 1000,
      });
      const submitterUser = (authUsers?.users || []).find(u => u.id === submitterId);
      const submitterEmail = submitterUser?.email;

      // Determine admin notification recipients
      const adminEmails: string[] = [];
      if (ADMIN_NOTIFICATION_EMAIL) {
        adminEmails.push(ADMIN_NOTIFICATION_EMAIL);
      } else {
        // Fallback: query superadmin emails
        const { data: superAdminProfiles } = await supabaseAdmin
          .from("profiles")
          .select("id")
          .or("role.eq.super_admin,role.eq.superadmin");

        const superAdminIds = (superAdminProfiles || []).map(p => p.id);

        if (superAdminIds.length > 0) {
          const { data: superAdminUsers } = await supabaseAdmin.auth.admin.listUsers({
            page: 1,
            perPage: 1000,
          });
          const superAdminEmails = (superAdminUsers?.users || [])
            .filter(u => superAdminIds.includes(u.id) && u.email)
            .map(u => u.email!);
          adminEmails.push(...superAdminEmails);
        }
      }

      // Alert each admin
      await Promise.all(adminEmails.map(adminEmail =>
        sendNewSupportTicketAlert({
          to: adminEmail,
          ticketSubject: subject,
          ticketDescription: description,
          companyName,
          createdBy: submitterName,
          ticketId: data.id,
        })
      ));

      // Confirmation email to the submitter
      if (submitterEmail) {
        await sendSupportTicketConfirmation({
          to: submitterEmail,
          contactName: submitterName,
          ticketSubject: subject,
          ticketDescription: description,
          ticketId: data.id,
        });
      }
    } catch (emailErr) {
      // Email failures should not block ticket creation
      console.error("Support ticket email error:", emailErr);
    }

    return NextResponse.json({ data });
  } catch (error: any) {
    console.error("API Route Error:", error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function GET(request: Request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseKey) {
      return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });
    }

    const { searchParams } = new URL(request.url);
    const company_id = searchParams.get('company_id');
    const all = searchParams.get('all') === 'true';

    const supabaseAdmin = createClient(supabaseUrl, supabaseKey);

    if (all) {
      const { data, error } = await supabaseAdmin
        .from('support_tickets')
        .select('*, companies(name)')
        .order('created_at', { ascending: false });

      if (error) return NextResponse.json({ error: error.message }, { status: 400 });

      const formatted = (data || []).map((t: any) => ({
        ...t,
        companies: Array.isArray(t.companies) ? t.companies[0] : t.companies,
      }));

      return NextResponse.json({ data: formatted });
    }

    if (!company_id) {
      return NextResponse.json({ error: 'Missing company_id' }, { status: 400 });
    }

    const { data, error } = await supabaseAdmin
      .from('support_tickets')
      .select('*')
      .eq('company_id', company_id)
      .order('created_at', { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    
    return NextResponse.json({ data });
  } catch (error: any) {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseKey) {
      return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });
    }

    const body = await request.json();
    const { id, status } = body;

    if (!id || !status) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    const allowed = ['pending', 'in_progress', 'resolved'];
    if (!allowed.includes(status)) {
      return NextResponse.json({ error: 'Invalid status value' }, { status: 400 });
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseKey);
    const { data, error } = await supabaseAdmin
      .from('support_tickets')
      .update({ status })
      .eq('id', id)
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    return NextResponse.json({ data });
  } catch (error: any) {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}