import { Resend } from "resend";

const resend = new Resend(process.env.RESEND_API_KEY!);

const FROM_EMAIL = process.env.RESEND_FROM_EMAIL || "VMS Portal <onboarding@resend.dev>";
const ADMIN_NOTIFICATION_EMAIL = process.env.ADMIN_NOTIFICATION_EMAIL;
const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "";

export { ADMIN_NOTIFICATION_EMAIL };

export async function sendEmail({
  to,
  subject,
  html,
}: {
  to: string;
  subject: string;
  html: string;
}) {
  if (!process.env.RESEND_API_KEY) {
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
  } catch (err: any) {
    console.error("Resend send failed:", err);
    return { success: false, error: err.message };
  }
}

/**
 * Email sent to superadmin when a new company registers.
 */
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
          A new company has registered on the VMS Portal and is pending your approval.
        </p>
        <div style="background-color: #f3f4f6; border-radius: 6px; padding: 16px; margin: 20px 0;">
          <p style="margin: 4px 0; color: #111827;"><strong>Company:</strong> ${companyName}</p>
          <p style="margin: 4px 0; color: #111827;"><strong>Contact Name:</strong> ${contactName}</p>
          <p style="margin: 4px 0; color: #111827;"><strong>Contact Email:</strong> ${contactEmail}</p>
          <p style="margin: 4px 0; color: #111827;"><strong>Contact Phone:</strong> ${contactPhone || "Not provided"}</p>
          <p style="margin: 4px 0; color: #111827;"><strong>Company ID:</strong> ${companyId}</p>
        </div>
        <a href="${APP_URL}/dashboard/superadmin/companies" style="background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">
          Review Companies
        </a>
        <br/><br/>
        <p style="color: #6b7280; font-size: 14px;">The account is currently locked. Approve it from the superadmin dashboard to activate the trial.</p>
      </div>
    `,
  });
}

/**
 * Email sent to a newly registered user (welcome + login link).
 */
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
    subject: "Welcome to VMS Portal - Account Created",
    html: `
      <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 8px;">
        <h2 style="color: #111827;">Welcome to VMS Portal, ${contactName}!</h2>
        <p style="color: #4b5563; font-size: 16px; line-height: 1.5;">
          Your account for <strong>${companyName}</strong> has been created successfully.
        </p>
        <div style="background-color: #fef3c7; border-left: 4px solid #f59e0b; padding: 12px; margin: 20px 0;">
          <p style="margin: 0; color: #92400e; font-weight: bold;">
            Status: Pending Approval &mdash; an administrator will review and activate your account shortly.
          </p>
        </div>
        <a href="${APP_URL}/login" style="background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">
          Log in to your Dashboard
        </a>
        <br/><br/>
        <p style="color: #6b7280; font-size: 14px;">Once approved, you will be able to manage visitors, gates, guards, and billing for your company.</p>
      </div>
    `,
  });
}

/**
 * Email sent to superadmin when a new support ticket is created.
 */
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
    subject: `New Support Ticket: ${ticketSubject}`,
    html: `
      <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 8px;">
        <h2 style="color: #111827;">New Support Ticket</h2>
        <p style="color: #4b5563; font-size: 16px; line-height: 1.5;">
          A new support ticket has been submitted by <strong>${companyName}</strong>.
        </p>
        <div style="background-color: #f3f4f6; border-radius: 6px; padding: 16px; margin: 20px 0;">
          <p style="margin: 4px 0; color: #111827;"><strong>Ticket ID:</strong> ${ticketId}</p>
          <p style="margin: 4px 0; color: #111827;"><strong>Subject:</strong> ${ticketSubject}</p>
          <p style="margin: 4px 0; color: #111827;"><strong>Company:</strong> ${companyName}</p>
          <p style="margin: 4px 0; color: #111827;"><strong>Submitted by:</strong> ${createdBy}</p>
          <p style="margin: 4px 0; color: #111827;"><strong>Description:</strong> ${ticketDescription}</p>
        </div>
        <a href="${APP_URL}/dashboard/superadmin/support" style="background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">
          Manage Support Tickets
        </a>
        <br/><br/>
        <p style="color: #6b7280; font-size: 14px;">Log in to the superadmin dashboard to review and respond to this ticket.</p>
      </div>
    `,
  });
}

/**
 * Email sent to the user who submitted a support ticket (confirmation).
 */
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
    subject: `Support Ticket Received: ${ticketSubject}`,
    html: `
      <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 8px;">
        <h2 style="color: #111827;">Support Ticket Received</h2>
        <p style="color: #4b5563; font-size: 16px; line-height: 1.5;">
          Hello ${contactName}, we have received your support request.
        </p>
        <div style="background-color: #f3f4f6; border-radius: 6px; padding: 16px; margin: 20px 0;">
          <p style="margin: 4px 0; color: #111827;"><strong>Ticket ID:</strong> ${ticketId}</p>
          <p style="margin: 4px 0; color: #111827;"><strong>Subject:</strong> ${ticketSubject}</p>
          <p style="margin: 4px 0; color: #111827;"><strong>Description:</strong> ${ticketDescription}</p>
          <p style="margin: 4px 0; color: #111827;"><strong>Status:</strong> Pending Review</p>
        </div>
        <p style="color: #4b5563; font-size: 16px;">
          Our support team will review your ticket and respond shortly. You can track the status in your Help Desk dashboard.
        </p>
        <br/><br/>
        <p style="color: #6b7280; font-size: 14px;">Thank you for using VMS Portal.</p>
      </div>
    `,
  });
}
