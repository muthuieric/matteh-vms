"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MessageSquare, Send } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { ActionButton } from "@/components/ui/action-button";
import { controlClass, Field, focusFirstInvalid } from "@/components/ui/field";
import { Panel, StatusBadge } from "@/components/ui/list-tools";
import { EmptyState, LoadError, Notice, SkeletonRows } from "@/components/ui/states";
import { SupportPhoneLink } from "@/components/SupportPhoneLink";
import { useAction } from "@/hooks/useAction";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import { requestJson } from "@/lib/request-json";
import { userMessage } from "@/lib/user-message";
import { cn } from "@/lib/utils";

type Ticket = {
  id: string;
  subject: string;
  description: string;
  status: "pending" | "in_progress" | "resolved";
  created_at: string;
};

const STATUS = {
  pending: { tone: "waiting", label: "Waiting for us" },
  in_progress: { tone: "good", label: "Being worked on" },
  resolved: { tone: "neutral", label: "Resolved" },
} as const;

export default function SupportPage() {
  const { user, companyId } = useCompanyProfile();
  const { busy, run } = useAction();
  const formRef = useRef<HTMLFormElement>(null);

  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [errors, setErrors] = useState<{ subject?: string; description?: string }>({});

  const load = useCallback(async () => {
    setRetrying(true);
    try {
      const { data } = await requestJson<{ data: Ticket[] }>(
        `/api/support?company_id=${companyId}`,
        "Your requests could not be loaded.",
        {},
        { cacheTtlMs: 30000 }
      );
      setTickets(data);
      setLoadError(null);
    } catch (error) {
      setLoadError(userMessage(error, "Your requests could not be loaded."));
    } finally {
      setRetrying(false);
    }
  }, [companyId]);

  useEffect(() => {
    if (!companyId) return;
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [companyId, load]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const problems: typeof errors = {};
    if (!subject.trim()) problems.subject = "Say in a few words what it is about.";
    if (!description.trim()) problems.description = "Describe what happened or what you need.";
    setErrors(problems);
    if (Object.keys(problems).length > 0) {
      focusFirstInvalid(formRef.current);
      return;
    }
    const sent = await run(
      "send",
      async () => {
        const { data } = await requestJson<{ data: Ticket }>(
          "/api/support",
          "Your request was not sent.",
          {
            method: "POST",
            body: { company_id: companyId, created_by: user?.id, subject, description },
          }
        );
        setTickets((current) => [data, ...(current ?? [])]);
      },
      {
        success: "Request sent",
        failure: "Request not sent",
        advice: "Your text is still in the form. Try again.",
      }
    );
    if (sent) {
      setSubject("");
      setDescription("");
    }
  };

  return (
    <>
      <PageHeader
        sectionLabel="Support"
        title="Get help"
        description="Ask us about gates, billing or accounts. Follow the answer to each request here."
      />

      <Notice tone="info" title="Is it urgent?">
        Call us on <SupportPhoneLink />.
      </Notice>

      <div className="grid items-start gap-4 sm:gap-6 lg:grid-cols-3">
        <Panel title="New request">
          <form ref={formRef} onSubmit={submit} className="space-y-4 p-4 sm:p-6" noValidate>
            <Field id="ticket-subject" label="Subject" required error={errors.subject}>
              {(control) => (
                <input
                  {...control}
                  aria-required="true"
                  placeholder="Add another gate"
                  value={subject}
                  onChange={(event) => {
                    setSubject(event.target.value);
                    setErrors({ ...errors, subject: undefined });
                  }}
                  className={controlClass}
                />
              )}
            </Field>
            <Field id="ticket-description" label="Details" required error={errors.description}>
              {(control) => (
                <textarea
                  {...control}
                  aria-required="true"
                  rows={5}
                  value={description}
                  onChange={(event) => {
                    setDescription(event.target.value);
                    setErrors({ ...errors, description: undefined });
                  }}
                  className={cn(controlClass, "h-auto min-h-32 resize-y py-2.5")}
                />
              )}
            </Field>
            <ActionButton
              type="submit"
              size="lg"
              className="w-full"
              busy={busy !== null}
              busyLabel="Sending..."
            >
              <Send aria-hidden="true" /> Send request
            </ActionButton>
          </form>
        </Panel>

        <div className="lg:col-span-2">
          {loadError && !tickets ? (
            <LoadError
              title="Your requests are not loaded"
              message={loadError}
              onRetry={() => void load()}
              retrying={retrying}
            />
          ) : (
            <Panel title="Your requests">
              {!tickets ? (
                <SkeletonRows label="Loading your requests" />
              ) : tickets.length === 0 ? (
                <EmptyState
                  icon={MessageSquare}
                  title="No requests yet"
                  description="Requests you send appear here with their status."
                />
              ) : (
                <ul className="m-0 list-none divide-y divide-[#DCE2EA] p-0">
                  {tickets.map((ticket) => (
                    <li key={ticket.id} className="px-4 py-4 sm:px-6">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <p className="m-0 min-w-0 break-words font-bold text-[#0D2842]">
                          {ticket.subject}
                        </p>
                        <StatusBadge tone={STATUS[ticket.status].tone}>
                          {STATUS[ticket.status].label}
                        </StatusBadge>
                      </div>
                      <p className="m-0 mt-1 whitespace-pre-line break-words text-sm text-[#26384D]">
                        {ticket.description}
                      </p>
                      <p className="m-0 mt-1.5 text-xs text-[#4A5B70]">
                        Sent{" "}
                        {new Date(ticket.created_at).toLocaleDateString("en-GB", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}
