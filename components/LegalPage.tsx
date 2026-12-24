import Link from "next/link";
import { SupportPhoneLink } from "@/components/SupportPhoneLink";
import { BRAND_NAME, COMPANY_ADDRESS, COMPANY_EMAIL, COMPANY_NAME } from "@/lib/brand";

export const legalLink = "text-[#0A6A90] underline underline-offset-2 hover:text-[#0A7BA7]";

/** Frame of the privacy policy and the terms. */
export function LegalPage({
  title,
  updated,
  intro,
  children,
}: {
  title: string;
  /** Change this with every change of the text. */
  updated: string;
  intro: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-[#F5F7FA]">
      <header className="border-b-4 border-[#F68220] bg-[#0D2842]">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-5 py-3">
          <Link href="/" className="inline-flex min-h-11 items-center text-base font-bold text-white">
            {BRAND_NAME}
          </Link>
          <nav aria-label="Legal pages" className="flex gap-5 text-sm">
            <Link href="/privacy" className="inline-flex min-h-11 items-center text-white underline underline-offset-4">
              Privacy
            </Link>
            <Link href="/terms" className="inline-flex min-h-11 items-center text-white underline underline-offset-4">
              Terms
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-10 text-[15px] leading-relaxed text-[#26384D]">
        <h1 className="m-0 text-3xl font-bold text-[#0D2842]">{title}</h1>
        <p className="m-0 mt-2 text-sm text-[#4A5B70]">Last updated: {updated}</p>
        <div className="mt-6 flex flex-col gap-3">{intro}</div>
        {children}
      </main>

      <footer className="border-t border-[#DCE2EA] bg-white">
        <div className="mx-auto max-w-3xl px-5 py-6 text-sm text-[#4A5B70]">
          {COMPANY_NAME}, {COMPANY_ADDRESS}
        </div>
      </footer>
    </div>
  );
}

export function LegalSection({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="mt-9 scroll-mt-6">
      <h2 className="m-0 text-xl font-bold text-[#0D2842]">{title}</h2>
      <div className="mt-3 flex flex-col gap-3">{children}</div>
    </section>
  );
}

export function LegalList({ items }: { items: React.ReactNode[] }) {
  return (
    <ul className="m-0 flex list-disc flex-col gap-1.5 pl-5">
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  );
}

export function LegalTable({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) {
  return (
    <div
      className="overflow-x-auto rounded-lg border border-[#DCE2EA] bg-white"
      tabIndex={0}
      role="region"
      aria-label={head.join(", ")}
    >
      <table className="w-full min-w-[34rem] border-collapse text-left text-sm">
        <thead className="bg-[#E6F4F9] text-[#0D2842]">
          <tr>
            {head.map((cell) => (
              <th key={cell} scope="col" className="px-3 py-2 font-semibold">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className="border-t border-[#DCE2EA] align-top">
              {row.map((cell, column) =>
                column === 0 ? (
                  <th key={column} scope="row" className="px-3 py-2 font-semibold">
                    {cell}
                  </th>
                ) : (
                  <td key={column} className="px-3 py-2">
                    {cell}
                  </td>
                )
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function LegalContact() {
  return (
    <p className="m-0">
      {COMPANY_NAME}, {COMPANY_ADDRESS}. Email{" "}
      <a href={`mailto:${COMPANY_EMAIL}`} className={legalLink}>
        {COMPANY_EMAIL}
      </a>{" "}
      or call <SupportPhoneLink />.
    </p>
  );
}
