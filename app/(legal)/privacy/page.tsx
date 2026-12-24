import type { Metadata } from "next";
import Link from "next/link";
import {
  LegalContact,
  legalLink,
  LegalList,
  LegalPage,
  LegalSection,
  LegalTable,
} from "@/components/LegalPage";
import { BRAND_NAME, COMPANY_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: `Privacy Policy | ${BRAND_NAME}`,
  description: `How ${BRAND_NAME} collects, protects, shares and deletes personal data.`,
};

// Each statement here describes what the code does. DATA_PROTECTION_COMPLIANCE.md says where.
export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      updated="24 December 2026"
      intro={
        <p className="m-0">
            {BRAND_NAME} is a visitor management system for buildings in Kenya. It is run by{" "}
            {COMPANY_NAME} (&ldquo;we&rdquo;). This policy explains what personal data the system
            holds, why, who receives it, when it is deleted, and your rights under the Kenya Data
            Protection Act, 2019.
        </p>
      }
    >
      <LegalSection id="who" title="1. Who is responsible for your data">
        <LegalList
          items={[
            <>
              <strong>If you visit a building:</strong> the organisation that runs the building
              decides what is asked at its gate and why. It is the data controller. We process the
              data on its behalf, as its data processor.
            </>,
            <>
              <strong>If your organisation has an account with us:</strong> we are the data
              controller for account, sign-in, support and billing data.
            </>,
          ]}
        />
      </LegalSection>

      <LegalSection id="data" title="2. What we collect">
        <LegalTable
          head={["About", "Data", "Used for"]}
          rows={[
            [
              "Visitors",
              "Name, and only what the building has switched on: phone number, ID type and number, vehicle registration, photo, host, purpose of visit, and answers to the building's own questions. Also entry and exit times and the gate.",
              "Checking you in and out, telling your host, building security, safety records",
            ],
            [
              "People on a building's restricted list",
              "Name, phone or ID number, and the reason, entered by the building",
              "Refusing entry to people the building has restricted",
            ],
            [
              "Hosts",
              "Name, phone number, email address and department, entered by the building",
              "Telling a host that a visitor has arrived",
            ],
            [
              "Administrators and guards",
              "Name, email address, phone number, role, and for each sign-in the IP address, approximate location based on it, and browser type",
              "Running the account and detecting misuse of it",
            ],
            [
              "Paying customers",
              "M-Pesa phone number, amounts, payment references and receipts. We never see your M-Pesa PIN",
              "Billing",
            ],
          ]}
        />
        <p className="m-0">
          Visitor pages also use your IP address for a short time to limit repeated requests.
        </p>
      </LegalSection>

      <LegalSection id="basis" title="3. Why we may use it">
        <p className="m-0">
          Visitors agree on the check-in form before their details are sent. Buildings may also
          rely on their legitimate interest in keeping people and property safe, or on a legal
          duty. We use account and billing data to provide the service that a customer has ordered
          and to meet our own legal duties. We do not sell personal data or use it for advertising.
        </p>
      </LegalSection>

      <LegalSection id="id-scan" title="4. Scanning an ID card">
        <p className="m-0">
          The form can fill in a name and ID number from a photo of the front of a Kenyan national
          ID. This is optional; the details can always be typed instead.
        </p>
        <LegalList
          items={[
            <>
              <strong>Consent comes first.</strong> No ID photo can be chosen or sent for scanning
              until the consent box on the form is ticked.
            </>,
            <>
              <strong>Who reads it.</strong> The photo is sent over an encrypted connection to an
              automated ID text-reading service located in the European Union, outside Kenya. It
              returns the text on the card.
            </>,
            <>
              <strong>The photo is not saved.</strong> Our system holds it in memory only while the
              text is being read. We never save it to our database, our file storage or a disk.
              The provider of the service states that it does not keep the photo or the result after
              processing.
            </>,
            <>
              <strong>What remains.</strong> Only the name and ID number that you check and submit
              on the form. Our logs record that a scan took place, not what was on the card.
            </>,
          ]}
        />
        <p className="m-0">
          Some phones keep their own copy of a photo that you take. Delete it from the phone if you
          do not want to keep it. The security photo of a visitor&apos;s face, where a building asks for
          one, is separate and is stored as described below.
        </p>
      </LegalSection>

      <LegalSection id="sharing" title="5. Who receives the data">
        <p className="m-0">
          Authorised guards and administrators of the building see its visitor records. A host
          receives the visitor&apos;s name, phone number and purpose of visit by email. We use these
          service providers, and each gets only what its task needs:
        </p>
        <LegalTable
          head={["Provider", "What it receives"]}
          rows={[
            ["Cloud database and sign-in provider (European Union)", "The records in section 2, except photo files"],
            ["Private cloud file storage", "Visitor security photos and company logos only. Never ID card photos"],
            ["Automated ID text-reading service (European Union)", "The ID card photo, during the scan only"],
            ["SMS delivery provider (Kenya)", "Visitor's phone number and entry code"],
            ["Email delivery provider", "Name and email address of the recipient, and the content of the message, such as an arrival alert, sign-in code or support reply"],
            ["Mobile money (M-Pesa) payment processor (Kenya)", "Paying customer's phone number, company name, amount and reference. No visitor data"],
            ["Web hosting and security infrastructure", "Data passes through it while a page or request is handled"],
            ["Request-limiting security service", "IP addresses and technical identifiers, for a short time"],
          ]}
        />
        <p className="m-0">
          You can ask us for the names of the providers that handle your data.
        </p>
        <p className="m-0">
          We may also disclose data when Kenyan law or a court order requires it. If you message us
          through a chat app, that app handles the message under its own terms.
        </p>
      </LegalSection>

      <LegalSection id="transfers" title="6. Data outside Kenya">
        <p className="m-0">
          Our database and the ID card reader are in the European Union. Other providers in section
          5 may also process data outside Kenya. We send data abroad only as the Data Protection Act
          allows, with safeguards for it or with your consent.
        </p>
      </LegalSection>

      <LegalSection id="security" title="7. How we protect it">
        <LegalList
          items={[
            "Data is encrypted at rest and in transit.",
            "Visitors' phone numbers, ID numbers, vehicle registrations and answers to a building's own questions have an extra layer of encryption. Staff can see the last four characters of the first three, to tell records apart.",
            "Names, hosts, purposes of visit and incident reports do not have this extra layer. Access to all records is limited by role and by company.",
            "Visitor photos are private files. Staff open them through a link that expires after 15 minutes.",
            "Entry and sign-in codes are stored in a scrambled form, expire, and allow a limited number of attempts. Administrators need an emailed code as well as a password.",
            "Important actions are recorded in an audit log that cannot be edited.",
          ]}
        />
        <p className="m-0">
          No system is completely secure. If a breach puts you at real risk, we will notify the Data
          Commissioner, the building concerned and the people affected as the Act requires.
        </p>
      </LegalSection>

      <LegalSection id="retention" title="8. When data is deleted">
        <LegalTable
          head={["Data", "Kept for"]}
          rows={[
            ["ID card photos used for scanning", "Not kept"],
            ["Visitor security photos", "7 days after registration, unless the building has set another period. The photo of a visitor who has not been checked out is kept until check-out or until the visitor record is erased"],
            ["Visitor records", "180 days, unless the building has set another period"],
            ["Entry codes", "Until the first nightly clean-up after they expire"],
            ["Sign-in history of staff", "90 days"],
            ["Restricted list entries", "Until the building removes them. An entry can be given an end date, after which it no longer has effect"],
            ["Account and support data", "While the account exists, and afterwards only as long as the law or a dispute requires"],
            ["Billing records", "As long as tax and accounting law requires"],
            ["Audit log", "For as long as it is needed for security and accountability. It holds internal references instead of visitor names, phone numbers or ID numbers"],
          ]}
        />
        <p className="m-0">
          A clean-up runs every night. It erases the name, phone number, ID number, vehicle
          registration, host, purpose, answers, codes, photo and linked incident text of every
          visitor whose period has ended. The visit times, gate and status stay as a record without a name.
        </p>
      </LegalSection>

      <LegalSection id="rights" title="9. Your rights">
        <p className="m-0">Under the Data Protection Act, 2019 you have the right to:</p>
        <LegalList
          items={[
            "be told how your personal data is used",
            "see the personal data held about you, and receive a copy of it",
            "object to the processing of all or part of it",
            "have false or misleading data corrected",
            "have data deleted that is false, misleading, out of date or no longer needed",
            "withdraw your consent at any time. This does not affect what was done before",
            "not be subject to a decision with serious effects for you that is made by a computer alone",
          ]}
        />
        <p className="m-0">
          The system compares visitors with the building&apos;s own restricted list, and a match can stop
          a check-in. If that happens to you, ask the building to have a person review it.
        </p>
        <p className="m-0">
          <strong>How to ask:</strong> visitors should contact the building they visited. You can
          also contact us, and we will pass the request on and help the building answer it. Customers
          and their staff can contact us directly. We must confirm who you are first. Requests are
          free and are answered within the time the law sets. A visitor who is still checked in has
          to check out before their record can be erased. A parent or guardian can act for a child.
        </p>
        <p className="m-0">
          If you are not satisfied, you can complain to the Office of the Data Protection
          Commissioner at{" "}
          <a href="https://www.odpc.go.ke" target="_blank" rel="noopener noreferrer" className={legalLink}>
            odpc.go.ke
          </a>
          .
        </p>
      </LegalSection>

      <LegalSection id="cookies" title="10. Cookies and browser storage">
        <p className="m-0">
          We only use storage that the service needs: to keep staff signed in, to remember that an
          administrator&apos;s emailed code was accepted, and to stop a payment from being sent twice. We
          use no advertising or analytics cookies.
        </p>
      </LegalSection>

      <LegalSection id="changes" title="11. Changes and contact">
        <p className="m-0">
          When this policy changes, we publish the new version here with a new date. We tell customers
          about important changes in advance. The{" "}
          <Link href="/terms" className={legalLink}>
            Terms of Service
          </Link>{" "}
          cover the use of {BRAND_NAME}.
        </p>
        <LegalContact />
      </LegalSection>
    </LegalPage>
  );
}
