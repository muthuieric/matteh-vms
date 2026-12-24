import type { Metadata } from "next";
import Link from "next/link";
import {
  LegalContact,
  legalLink,
  LegalList,
  LegalPage,
  LegalSection,
} from "@/components/LegalPage";
import { PRICE_PER_VISITOR } from "@/lib/billing/pricing";
import { BRAND_NAME, COMPANY_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: `Terms of Service | ${BRAND_NAME}`,
  description: `The terms for using ${BRAND_NAME}, including acceptable use, billing and liability.`,
};

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      updated="24 December 2026"
      intro={
        <p className="m-0">
          These terms are an agreement between {COMPANY_NAME} (&ldquo;we&rdquo;), which runs{" "}
          {BRAND_NAME}, and the organisation that registers for it (&ldquo;you&rdquo;). By
          registering, you accept them and confirm that you may do so for your organisation. Visitors
          only accept the short terms shown on the check-in form.
        </p>
      }
    >
      <LegalSection id="service" title="1. The service">
        <p className="m-0">
          {BRAND_NAME} registers visitors, checks them against your restricted list, tells hosts that
          a visitor has arrived, and keeps a record of entries and exits. We approve each new
          organisation before its account starts to work. We may improve or change the service. We
          tell you in advance if a change removes something important that you use.
        </p>
      </LegalSection>

      <LegalSection id="account" title="2. Your account">
        <LegalList
          items={[
            "Give correct registration details and keep them up to date.",
            "Give each guard and administrator their own account, and remove it when they leave.",
            "Keep passwords and codes secret. You are responsible for what is done with your accounts, unless we caused the misuse.",
            "Tell us at once if you think that someone else has access.",
          ]}
        />
      </LegalSection>

      <LegalSection id="use" title="3. Acceptable use">
        <p className="m-0">You and your users must not:</p>
        <LegalList
          items={[
            "use the service for anything unlawful, or to discriminate against, harass or track people",
            "collect more about visitors than building security and safety need, or use their data for marketing",
            "scan or photograph a person's ID card without their consent",
            "add someone to the restricted list without a fair and lawful reason",
            "enter false records, or data that you have no right to use",
            "try to reach another organisation's data, get around security or usage limits, or disrupt the service",
            "copy, resell or reverse engineer the service, except where the law allows it",
          ]}
        />
      </LegalSection>

      <LegalSection id="data" title="4. Personal data">
        <p className="m-0">
          You are the data controller for your visitors, hosts and staff, and we are your data
          processor. You decide which details your gates ask for. You must have a lawful reason for
          them, tell people about it, and answer their requests under the Kenya Data Protection Act,
          2019.
        </p>
        <p className="m-0">
          We process this data only to provide the service and on your instructions, keep it
          confidential and secure, help you answer requests, tell you about a breach without undue
          delay, and erase visitor data when its retention period ends. You allow us to use the
          service providers listed in the{" "}
          <Link href="/privacy#sharing" className={legalLink}>
            Privacy Policy
          </Link>
          , which is part of these terms. Your data remains yours.
        </p>
      </LegalSection>

      <LegalSection id="billing" title="5. Pricing and billing">
        <p className="m-0">
          One price applies to everyone: every visitor entered into the system is billed at{" "}
          <strong>KES {PRICE_PER_VISITOR} per visitor</strong>. A visitor counts when they are checked
          in. Registrations that do not lead to entry are free.
        </p>
        <LegalList
          items={[
            "A new account starts with a free trial of one month, unless we agree on another length. Visitors checked in during the trial are free.",
            "Prices are in Kenya shillings. You pay by M-Pesa. We never take money automatically: you approve each payment on your phone.",
            "The billing page shows the amount before you pay. Tell us about an error as soon as you can, and we will check it and correct it.",
            "If a payment is reversed, that amount becomes due again.",
            "If you paid by mistake or were charged too much, contact us. We refund what was not owed. Other refunds are given where the law requires them.",
            "We tell you before a price rises. The new price applies from your next billing period.",
          ]}
        />
      </LegalSection>

      <LegalSection id="suspension" title="6. Late payment and suspension">
        <p className="m-0">
          If an amount stays unpaid, we may limit your account. In the first step your gates keep
          working, but administrators can only open some pages, including billing and support. In the
          second step the gates stop as well, and administrators can only pay or ask for help. We give
          you notice first, unless we must act at once because of a security risk, unlawful use or a
          legal order.
        </p>
      </LegalSection>

      <LegalSection id="ending" title="7. Ending the agreement">
        <p className="m-0">
          You can cancel at any time by contacting us. What you already owe remains due. We can end
          the agreement with reasonable notice, or at once if you seriously break these terms. Ask us
          for a copy of your records before the account closes. After that we delete personal data,
          except what the law requires us to keep.
        </p>
      </LegalSection>

      <LegalSection id="warranty" title="8. What we do not promise">
        <p className="m-0">
          We provide the service with reasonable skill and care, but we cannot promise that it never
          fails. It depends on the internet, mobile networks, M-Pesa and other providers. SMS and
          emails can arrive late or not at all. Reading an ID card can give a wrong name or number, so
          a person must check the result against the card. {BRAND_NAME} supports your guards and does
          not replace them, and it does not prove that an ID card is genuine. Keep a manual procedure
          for times when the system is not available.
        </p>
      </LegalSection>

      <LegalSection id="liability" title="9. Limitation of liability">
        <p className="m-0">As far as Kenyan law allows:</p>
        <LegalList
          items={[
            "we are not liable for lost profit, lost business or other indirect loss",
            "we are not liable for what visitors, guards or other people do at your premises, or for failures of networks and providers outside our control",
            "our total liability for all claims in any 12 months is limited to the fees you paid us in the 12 months before the first of them",
          ]}
        />
        <p className="m-0">
          Nothing in these terms limits liability for death or injury caused by negligence, for fraud,
          for the rights of people under the Data Protection Act, or for anything else that cannot be
          limited by law.
        </p>
      </LegalSection>

      <LegalSection id="property" title="10. Our property">
        <p className="m-0">
          The software, design and name {BRAND_NAME} belong to {COMPANY_NAME} or its licensors. You may
          use them for your own organisation while this agreement lasts. You allow us to show your
          name and logo to your visitors and staff in the service.
        </p>
      </LegalSection>

      <LegalSection id="law" title="11. Law, changes and contact">
        <p className="m-0">
          The laws of Kenya apply. We will first try to settle a dispute with you in good faith. If
          that fails, the courts of Kenya decide. If part of these terms is not valid, the rest still
          applies.
        </p>
        <p className="m-0">
          When these terms change, we publish them here with a new date and tell you about important
          changes in advance. If you do not agree with a change, you can cancel before it applies.
        </p>
        <LegalContact />
      </LegalSection>
    </LegalPage>
  );
}
