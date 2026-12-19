import { Resend } from "resend";

const FROM_EMAIL = process.env.RESEND_FROM_EMAIL || "matteh-vms <onboarding@resend.dev>";
const ADMIN_NOTIFICATION_EMAIL = process.env.ADMIN_NOTIFICATION_EMAIL;
const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "";

export { ADMIN_NOTIFICATION_EMAIL };

export function escapeHtml(input: string | null | undefined): string {
  if (!input) return "";
  return String(input)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getResendClient(): Resend | null {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return null;
  return new Resend(apiKey);
}

export async function sendEmail({
  to,
  subject,
  html,
}: {
  to: string;
  subject: string;
  html: string;
}): Promise<{ success: boolean; data?: unknown; error?: string }> {
  const resend = getResendClient();
  if (!resend) {
    console.warn("RESEND_API_KEY not configured. Skipping email.");
    return { success: false, error: "RESEND_API_KEY not configured" };
  }

  try {
    const { data, error } = await resend.emails.send({
      from: FROM_EMAIL,
      to: [to],
      subject,
      html,
    });
    if (error) {
      console.error("Resend error:", error);
      return { success: false, error: error.message };
    }
    return { success: true, data };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Email send failed";
    console.error("Resend send failed:", message);
    return { success: false, error: message };
  }
}

export async function sendNewRegistrationAlert({
  to,
  companyName,
  contactName,
  contactEmail,
  contactPhone,
  companyId,
}: {
  to: string;
  companyName: string;
  contactName: string;
  contactEmail: string;
  contactPhone?: string | null;
  companyId: string;
}) {
  return sendEmail({
    to,
    subject: "New Company Registration Pending Approval",
    html: `
      <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 8px;">
        <h2 style="color: #111827;">New Company Registration</h2>
        <p style="color: #4b5563; font-size: 16px; line-height: 1.5;">
          A new company has registered on the matteh-vms and is pending your approval.
        </p>
        <div style="background-color: #f3f4f6; border-radius: 6px; padding: 16px; margin: 20px 0;">
          <p style="margin: 4px 0; color: #111827;"><strong>Company:</strong> ${escapeHtml(companyName)}</p>
          <p style="margin: 4px 0; color: #111827;"><strong>Contact Name:</strong> ${escapeHtml(contactName)}</p>
          <p style="margin: 4px 0; color: #111827;"><strong>Contact Email:</strong> ${escapeHtml(contactEmail)}</p>
          <p style="margin: 4px 0; color: #111827;"><strong>Contact Phone:</strong> ${escapeHtml(contactPhone) || "Not provided"}</p>
          <p style="margin: 4px 0; color: #111827;"><strong>Company ID:</strong> ${escapeHtml(companyId)}</p>
        </div>
        <a href="${escapeHtml(APP_URL)}/dashboard/superadmin/companies" style="background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">
          Review Companies
        </a>
        <br/><br/>
        <p style="color: #6b7280; font-size: 14px;">The account is currently locked. Approve it from the superadmin dashboard to activate the trial.</p>
      </div>
    `,
  });
}

export async function sendWelcomeEmail({
  to,
  contactName,
  companyName,
}: {
  to: string;
  contactName: string;
  companyName: string;
}) {
  return sendEmail({
    to,
    subject: "Welcome to matteh-vms - Account Approved",
    html: `
      <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 8px;">
        <h2 style="color: #111827;">Welcome to matteh-vms, ${escapeHtml(contactName)}!</h2>
        <p style="color: #4b5563; font-size: 16px; line-height: 1.5;">
          Your workspace for <strong>${escapeHtml(companyName)}</strong> has been approved and your 1-month free trial is now active.
        </p>
        <a href="${escapeHtml(APP_URL)}/login" style="background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">
          Log in to your Dashboard
        </a>
        <br/><br/>
        <p style="color: #6b7280; font-size: 14px;">You can now manage visitors, gates, guards, and data protection settings for your company.</p>
      </div>
    `,
  });
}

export async function sendNewSupportTicketAlert({
  to,
  ticketSubject,
  ticketDescription,
  companyName,
  createdBy,
  ticketId,
}: {
  to: string;
  ticketSubject: string;
  ticketDescription: string;
  companyName: string;
  createdBy: string;
  ticketId: string;
}) {
  return sendEmail({
    to,
    subject: `New Support Ticket: ${ticketSubject.slice(0, 120)}`,
    html: `
      <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 8px;">
        <h2 style="color: #111827;">New Support Ticket</h2>
        <p style="color: #4b5563; font-size: 16px; line-height: 1.5;">
          A new support ticket has been submitted by <strong>${escapeHtml(companyName)}</strong>.
        </p>
        <div style="background-color: #f3f4f6; border-radius: 6px; padding: 16px; margin: 20px 0;">
          <p style="margin: 4px 0; color: #111827;"><strong>Ticket ID:</strong> ${escapeHtml(ticketId)}</p>
          <p style="margin: 4px 0; color: #111827;"><strong>Subject:</strong> ${escapeHtml(ticketSubject)}</p>
          <p style="margin: 4px 0; color: #111827;"><strong>Company:</strong> ${escapeHtml(companyName)}</p>
          <p style="margin: 4px 0; color: #111827;"><strong>Submitted by:</strong> ${escapeHtml(createdBy)}</p>
          <p style="margin: 4px 0; color: #111827;"><strong>Description:</strong> ${escapeHtml(ticketDescription)}</p>
        </div>
        <a href="${escapeHtml(APP_URL)}/dashboard/superadmin/support" style="background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">
          Manage Support Tickets
        </a>
        <br/><br/>
        <p style="color: #6b7280; font-size: 14px;">Log in to the superadmin dashboard to review and respond to this ticket.</p>
      </div>
    `,
  });
}

export async function sendSupportTicketConfirmation({
  to,
  contactName,
  ticketSubject,
  ticketDescription,
  ticketId,
}: {
  to: string;
  contactName: string;
  ticketSubject: string;
  ticketDescription: string;
  ticketId: string;
}) {
  return sendEmail({
    to,
    subject: `Support Ticket Received: ${ticketSubject.slice(0, 120)}`,
    html: `
      <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 8px;">
        <h2 style="color: #111827;">Support Ticket Received</h2>
        <p style="color: #4b5563; font-size: 16px; line-height: 1.5;">
          Hello ${escapeHtml(contactName)}, we have received your support request.
        </p>
        <div style="background-color: #f3f4f6; border-radius: 6px; padding: 16px; margin: 20px 0;">
          <p style="margin: 4px 0; color: #111827;"><strong>Ticket ID:</strong> ${escapeHtml(ticketId)}</p>
          <p style="margin: 4px 0; color: #111827;"><strong>Subject:</strong> ${escapeHtml(ticketSubject)}</p>
          <p style="margin: 4px 0; color: #111827;"><strong>Description:</strong> ${escapeHtml(ticketDescription)}</p>
          <p style="margin: 4px 0; color: #111827;"><strong>Status:</strong> Pending Review</p>
        </div>
        <p style="color: #4b5563; font-size: 16px;">
          Our support team will review your ticket and respond shortly. You can track the status in your Help Desk dashboard.
        </p>
        <br/><br/>
        <p style="color: #6b7280; font-size: 14px;">Thank you for using matteh-vms.</p>
      </div>
    `,
  });
}

export async function sendHostArrivalEmail({
  to,
  hostName,
  visitorName,
  visitorPhone,
  companyName,
  purpose,
  visitorPhoto,
  confirmLink,
}: {
  to: string;
  hostName: string;
  visitorName: string;
  visitorPhone?: string | null;
  companyName: string;
  purpose?: string | null;
  visitorPhoto?: string | null;
  confirmLink: string;
}) {
  const safePhoto =
    visitorPhoto && /^https:\/\//i.test(visitorPhoto) ? escapeHtml(visitorPhoto) : null;

  return sendEmail({
    to,
    subject: `Arrival Alert: ${visitorName.slice(0, 80)} is here to see you`,
    html: `
      <div style="font-family: Arial, sans-serif; padding: 20px; color: #333; max-width: 500px; margin: 0 auto; border: 1px solid #e4e4e7; border-radius: 12px;">
        <h2 style="color: #000; margin-top: 0;">Hello ${escapeHtml(hostName)},</h2>
        <p>You have a visitor waiting at the security gate for <strong>${escapeHtml(companyName)}</strong>.</p>
        <div style="background: #f4f4f5; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #2563eb;">
          ${safePhoto ? `<img src="${safePhoto}" alt="Visitor Photo" style="width: 80px; height: 80px; border-radius: 50%; object-fit: cover; margin-bottom: 15px; border: 2px solid #e4e4e7; display: block;" />` : ""}
          <p style="margin: 0 0 10px 0;"><strong>Visitor Name:</strong> ${escapeHtml(visitorName)}</p>
          <p style="margin: 0 0 10px 0;"><strong>Phone Number:</strong> ${escapeHtml(visitorPhone) || "Not provided"}</p>
          <p style="margin: 0 0 10px 0;"><strong>Stated Purpose:</strong> ${escapeHtml(purpose) || "Not stated"}</p>
        </div>
        <div style="margin: 30px 0;">
          <p style="font-size: 14px; color: #52525b; margin-bottom: 10px;">When the visitor arrives, please ask them for the <strong>OTP code</strong> they received at the gate.</p>
          <p style="font-size: 14px; color: #52525b; margin-bottom: 5px;">Click the link below to enter their code and confirm their visit:</p>
          <a href="${escapeHtml(confirmLink)}" style="color: #2563eb; font-weight: bold; font-size: 16px; word-break: break-all;">
            ${escapeHtml(confirmLink)}
          </a>
        </div>
        <p style="font-size: 12px; color: #71717a; margin-bottom: 0;">
          If you are not expecting this visitor, please contact security.
        </p>
      </div>
    `,
  });
}
