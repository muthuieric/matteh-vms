import Link from "next/link";
import { PassQr } from "@/components/PassQr";
import { actionButtonClass } from "@/components/ui/action-button";
import { passPath } from "@/lib/visitors/pass-link";

/** What a visitor keeps after registering: the QR code, the visit code and a link to both. */
export function VisitCode({ pass }: { pass: { token: string; code: string } }) {
  return (
    <>
      <PassQr token={pass.token} />
      <div
        data-surface="dark"
        className="rounded-xl border-b-4 border-b-[#F68220] bg-[#0D2842] p-4 text-center text-white"
      >
        <p className="m-0 text-sm font-semibold text-[#F68220]">Visit code</p>
        <p className="m-0 mt-1 pl-[0.3em] font-mono text-3xl font-bold tracking-[0.3em]">
          {pass.code}
        </p>
      </div>
      <Link href={passPath(pass.token)} className={actionButtonClass("secondary", "lg", "w-full")}>
        Open my visitor pass
      </Link>
    </>
  );
}
