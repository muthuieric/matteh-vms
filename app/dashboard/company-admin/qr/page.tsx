"use client";

import { useState, useSyncExternalStore } from "react";
import { Check, Copy, Printer } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { QrImage } from "@/components/QrImage";
import { ActionButton } from "@/components/ui/action-button";
import { controlClass, Field } from "@/components/ui/field";
import { SkeletonRows } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import { copyTextToClipboard } from "@/lib/clipboard";
import { BRAND_NAME } from "@/lib/brand";
import { cn } from "@/lib/utils";

const POSTERS = [
  {
    path: "gate",
    place: "Entrance",
    title: "Visitor check-in",
    text: "Scan this code with your phone camera to register before you enter.",
    steps: ["Scan with your camera", "Enter your details", "Show your pass to the guard"],
    edge: "border-b-[#0A7BA7]",
  },
  {
    path: "checkout",
    place: "Exit",
    title: "Visitor check-out",
    text: "Scan this code with your phone camera to check out as you leave.",
    steps: ["Scan with your camera", "Enter your visit code", "You are checked out"],
    edge: "border-b-[#F68220]",
  },
] as const;

const noSubscription = () => () => {};

export default function QrPostersPage() {
  const { company, companyId } = useCompanyProfile();
  const origin = useSyncExternalStore(
    noSubscription,
    () => window.location.origin,
    () => ""
  );
  const ready = Boolean(companyId && origin);

  return (
    <>
      <div className="print:hidden">
        <PageHeader
          sectionLabel="QR codes"
          title="Gate posters"
          description="Print these and put them up at your entrance and exit."
          actions={
            <ActionButton tone="accent" onClick={() => window.print()} disabled={!ready}>
              <Printer aria-hidden="true" /> Print both posters
            </ActionButton>
          }
        />
      </div>

      {!ready ? (
        <SkeletonRows label="Loading your QR codes" rows={2} />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2 print:block">
          {POSTERS.map((poster) => {
            const link = `${origin}/${companyId}/${poster.path}`;
            return (
              <section key={poster.path} className="space-y-4">
                <div className="overflow-hidden rounded-[12px] border border-[#DCE2EA] bg-white print:break-after-page print:border-0">
                  <p
                    className={cn(
                      "m-0 border-b-4 bg-[#0D2842] px-6 py-3 text-center text-sm font-semibold text-white print:py-6 print:text-2xl",
                      poster.edge
                    )}
                  >
                    {company?.name || BRAND_NAME} · {poster.place}
                  </p>
                  <div className="flex flex-col items-center gap-5 px-5 py-6 text-center print:gap-10 print:py-12">
                    <div>
                      <h2 className="m-0 text-2xl font-bold text-[#0D2842] print:text-5xl">
                        {poster.title}
                      </h2>
                      <p className="mx-auto m-0 mt-2 max-w-xs text-sm text-[#4A5B70] print:max-w-lg print:text-xl">
                        {poster.text}
                      </p>
                    </div>
                    <QrImage
                      value={link}
                      size={500}
                      alt={`QR code for ${poster.title.toLowerCase()}`}
                      className="h-48 w-48 print:h-80 print:w-80"
                    />
                    <ol className="m-0 list-none space-y-2.5 p-0 text-left">
                      {poster.steps.map((step, index) => (
                        <li
                          key={step}
                          className="flex items-center gap-3 text-sm font-semibold text-[#0D2842] print:text-xl"
                        >
                          <span
                            aria-hidden="true"
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0D2842] text-sm font-bold text-white print:h-10 print:w-10 print:text-lg"
                          >
                            {index + 1}
                          </span>
                          {step}
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>
                <CopyLink id={`${poster.path}-link`} label={`${poster.title} link`} link={link} />
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}

function CopyLink({ id, label, link }: { id: string; label: string; link: string }) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    if (await copyTextToClipboard(link)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } else {
      toast({
        type: "error",
        title: "Link not copied",
        description: "The browser refused. Select the link in the box and copy it yourself.",
      });
    }
  };

  return (
    <div className="flex items-end gap-2.5 rounded-[12px] border border-[#DCE2EA] bg-white p-4 print:hidden">
      <Field id={id} label={label} className="flex-1">
        {(control) => (
          <input
            {...control}
            readOnly
            value={link}
            onFocus={(event) => event.target.select()}
            className={cn(controlClass, "h-11 text-sm")}
          />
        )}
      </Field>
      <ActionButton onClick={() => void copy()} aria-label={`Copy the ${label.toLowerCase()}`}>
        {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
        <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
      </ActionButton>
    </div>
  );
}
