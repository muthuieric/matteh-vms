import { AlertOctagon } from "lucide-react";
import { PublicPage } from "@/components/PublicPage";
import { ActionButton } from "@/components/ui/action-button";
import { LoadingState } from "@/components/ui/states";

export function PublicPageLoading() {
  return (
    <PublicPage title="One moment">
      <LoadingState label="Loading this building's page..." className="py-8" />
    </PublicPage>
  );
}

export function PublicPageError({
  message,
  advice,
  onRetry,
  retrying,
}: {
  message: string;
  advice: string;
  onRetry: () => void;
  retrying: boolean;
}) {
  return (
    <PublicPage icon={<AlertOctagon aria-hidden="true" />} title="This page is not available">
      <div role="alert" className="space-y-2 text-center text-sm leading-relaxed">
        <p className="m-0 font-semibold text-[#0D2842]">{message}</p>
        <p className="m-0 text-[#4A5B70]">{advice}</p>
      </div>
      <ActionButton
        size="lg"
        className="w-full"
        onClick={onRetry}
        busy={retrying}
        busyLabel="Trying..."
      >
        Try again
      </ActionButton>
    </PublicPage>
  );
}
