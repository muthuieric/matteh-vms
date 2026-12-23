"use client";

import { useState } from "react";
import Image from "next/image";
import { Info, UserCircle, UserPlus } from "lucide-react";
import { VISIT_CODE_LENGTH } from "@/components/CodeField";
import { ActionButton } from "@/components/ui/action-button";
import { StatusBadge } from "@/components/ui/list-tools";
import { EmptyState } from "@/components/ui/states";
import { kenyaDayStart } from "@/lib/visitors/dates";
import type { GateVisitor } from "@/lib/visitors/types";
import { ResendCodeButton } from "./ResendCodeButton";

export type StatusFilter = "all" | "pending" | "checked_in";

interface VisitorActions {
  onViewInfo: (visitor: GateVisitor) => void;
  onSendOTP: (visitor: GateVisitor) => void;
  onConfirmOTP: (visitor: GateVisitor) => void | Promise<void>;
  onCheckInWithoutCode: (visitor: GateVisitor) => void | Promise<unknown>;
  onCheckOut: (visitor: GateVisitor) => void | Promise<unknown>;
  onDelete: (visitor: GateVisitor) => void;
  onEnlargePhoto: (photo: { url: string; name: string }) => void;
  /** Texts a code to the visitor and opens the code box. */
  onVerify: (visitor: GateVisitor) => void;
  onCancelVerify: () => void;
  verifyingId: string | null;
  sendingOtpId: string | null;
  /** The visitors with a check-in, check-out or removal under way. */
  busyIds: ReadonlySet<string>;
  resendReadyAt: Record<string, number>;
  otpInput: string;
  setOtpInput: (value: string) => void;
}

interface VisitorListProps extends VisitorActions {
  visitors: GateVisitor[];
  searchTerm: string;
  statusFilter: StatusFilter;
  onClearFilters: () => void;
  onAddVisitor: () => void;
}

function matches(visitor: GateVisitor, searchTerm: string, statusFilter: StatusFilter): boolean {
  const inside = visitor.status === "checked_in";
  if (statusFilter === "checked_in" && !inside) return false;
  if (statusFilter === "pending" && inside) return false;
  const query = searchTerm.trim().toLowerCase();
  if (!query) return true;
  return [
    visitor.name,
    visitor.phone,
    visitor.id_number,
    visitor.host_name,
    visitor.gate_name,
    visitor.vehicle_reg,
    ...Object.values(visitor.custom_data ?? {}),
  ].some((value) => typeof value === "string" && value.toLowerCase().includes(query));
}

/** The time, with the date for a visitor who is still inside from an earlier day. */
function registeredAt(value: string): string {
  const date = new Date(value);
  return date.toLocaleString("en-GB", {
    ...(date < kenyaDayStart() ? { day: "numeric", month: "short" } : {}),
    hour: "2-digit",
    minute: "2-digit",
  });
}

function hasDetails(visitor: GateVisitor): boolean {
  return Boolean(
    visitor.host_name ||
      visitor.purpose ||
      visitor.vehicle_reg ||
      Object.values(visitor.custom_data ?? {}).some((value) => String(value ?? "").trim())
  );
}

export function VisitorList({
  visitors,
  searchTerm,
  statusFilter,
  onClearFilters,
  onAddVisitor,
  ...actions
}: VisitorListProps) {
  if (visitors.length === 0) {
    return (
      <EmptyState
        icon={UserPlus}
        title="Nobody is waiting or inside"
        description="Register a visitor, or let visitors scan the gate QR code."
        action={<ActionButton onClick={onAddVisitor}>New visitor</ActionButton>}
      />
    );
  }

  const shown = visitors.filter((visitor) => matches(visitor, searchTerm, statusFilter));
  if (shown.length === 0) {
    return (
      <EmptyState
        icon={UserCircle}
        title="No visitor matches"
        description="Check the spelling, or show everyone again."
        action={
          <ActionButton tone="secondary" onClick={onClearFilters}>
            Show all visitors
          </ActionButton>
        }
      />
    );
  }

  return (
    <ul className="m-0 list-none divide-y divide-[#DCE2EA] p-0">
      {shown.map((visitor) => (
        <VisitorRow key={visitor.id} visitor={visitor} {...actions} />
      ))}
    </ul>
  );
}

function VisitorRow({
  visitor,
  onViewInfo,
  onSendOTP,
  onConfirmOTP,
  onCheckInWithoutCode,
  onCheckOut,
  onDelete,
  onEnlargePhoto,
  onVerify,
  onCancelVerify,
  verifyingId,
  sendingOtpId,
  busyIds,
  resendReadyAt,
  otpInput,
  setOtpInput,
}: VisitorActions & { visitor: GateVisitor }) {
  const waiting = visitor.status !== "checked_in";
  const busy = busyIds.has(visitor.id);
  const sending = sendingOtpId === visitor.id;
  const photoUrl = visitor.photo_url;

  return (
    <li className="flex flex-col gap-3 px-4 py-4 sm:px-6 xl:flex-row xl:items-center xl:justify-between">
      <div className="flex min-w-0 items-center gap-3">
        {photoUrl ? (
          <button
            type="button"
            onClick={() => onEnlargePhoto({ url: photoUrl, name: visitor.name })}
            aria-label={`Enlarge the photo of ${visitor.name}`}
            className="h-12 w-12 shrink-0 cursor-pointer overflow-hidden rounded-full border border-[#C3CCD8] p-0"
          >
            <Image
              src={photoUrl}
              alt=""
              width={48}
              height={48}
              className="h-full w-full object-cover"
              unoptimized
            />
          </button>
        ) : (
          <span
            aria-hidden="true"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#DCE2EA] bg-[#E8EEF4] text-[#0A6A90]"
          >
            <UserCircle className="h-7 w-7" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="m-0 flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className="min-w-0 break-words text-base font-bold text-[#0D2842]">
              {visitor.name}
            </span>
            {waiting ? (
              <StatusBadge tone="waiting">Waiting</StatusBadge>
            ) : (
              <StatusBadge tone="good">Inside</StatusBadge>
            )}
          </p>
          <p className="m-0 mt-1 text-sm text-[#4A5B70]">
            {[
              registeredAt(visitor.created_at),
              visitor.phone,
              visitor.id_number ? `ID ${visitor.id_number}` : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p className="m-0 mt-0.5 break-words text-sm text-[#4A5B70]">
            Host: {visitor.host_name ?? "not given"} · Gate: {visitor.gate_name ?? "not set"}
          </p>
        </div>
        {hasDetails(visitor) && (
          <ActionButton
            tone="secondary"
            onClick={() => onViewInfo(visitor)}
            aria-label={`Visit details of ${visitor.name}`}
            title="Visit details"
            className="w-11 shrink-0 px-0"
          >
            <Info aria-hidden="true" />
          </ActionButton>
        )}
      </div>

      {!waiting ? (
        <ActionButton
          tone="secondary"
          busy={busy}
          busyLabel="Checking out..."
          onClick={() => void onCheckOut(visitor)}
          className="xl:shrink-0"
        >
          Check out
        </ActionButton>
      ) : verifyingId === visitor.id ? (
        <CodeEntry
          visitor={visitor}
          code={otpInput}
          onCode={setOtpInput}
          busy={busy}
          onConfirm={() => void onConfirmOTP(visitor)}
          onCancel={onCancelVerify}
          resend={
            visitor.can_receive_code ? (
              <ResendCodeButton
                readyAt={resendReadyAt[visitor.id] ?? 0}
                sending={sending}
                onResend={() => onSendOTP(visitor)}
              />
            ) : null
          }
        />
      ) : (
        <div className="grid grid-cols-2 gap-2 sm:flex xl:shrink-0">
          {visitor.can_receive_code ? (
            <ActionButton
              onClick={() => onVerify(visitor)}
              busy={sending}
              busyLabel="Sending code..."
              disabled={busy}
              aria-label={`Verify ${visitor.name}: send an SMS code`}
            >
              Verify
            </ActionButton>
          ) : (
            <ActionButton
              onClick={() => void onCheckInWithoutCode(visitor)}
              busy={busy}
              busyLabel="Checking in..."
            >
              Check in without code
            </ActionButton>
          )}
          <ActionButton
            tone="dangerOutline"
            disabled={busy || sending}
            onClick={() => onDelete(visitor)}
          >
            Remove
          </ActionButton>
        </div>
      )}
    </li>
  );
}

function CodeEntry({
  visitor,
  code,
  onCode,
  busy,
  onConfirm,
  onCancel,
  resend,
}: {
  visitor: GateVisitor;
  code: string;
  onCode: (code: string) => void;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  resend: React.ReactNode;
}) {
  const [incomplete, setIncomplete] = useState(false);
  const noteId = `code-note-${visitor.id}`;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (code.length === VISIT_CODE_LENGTH) onConfirm();
    else setIncomplete(true);
  };

  return (
    <form
      onSubmit={submit}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !busy) onCancel();
      }}
      noValidate
      className="xl:shrink-0"
    >
      <div className="grid grid-cols-2 gap-2 sm:flex">
        <input
          type="text"
          inputMode="numeric"
          autoComplete="off"
          autoFocus
          placeholder="000000"
          aria-label={`Visit code of ${visitor.name}`}
          aria-invalid={incomplete || undefined}
          aria-describedby={incomplete ? noteId : undefined}
          value={code}
          onChange={(event) => {
            setIncomplete(false);
            onCode(event.target.value.replace(/\D/g, "").slice(0, VISIT_CODE_LENGTH));
          }}
          className="h-11 min-w-0 rounded-lg border border-[#C3CCD8] bg-white px-2 text-center font-mono text-lg font-bold tracking-[0.15em] text-[#0D2842] placeholder:text-[#8A97A8] aria-invalid:border-[#B4500A] sm:w-36"
        />
        <ActionButton type="submit" busy={busy} busyLabel="Checking...">
          Check in
        </ActionButton>
        {resend}
        <ActionButton
          tone="secondary"
          disabled={busy}
          onClick={onCancel}
          className={resend ? undefined : "col-span-2"}
        >
          Cancel
        </ActionButton>
      </div>
      {incomplete && (
        <p id={noteId} role="alert" className="m-0 mt-1.5 text-sm font-medium text-[#B4500A]">
          Enter all {VISIT_CODE_LENGTH} digits.
        </p>
      )}
    </form>
  );
}
