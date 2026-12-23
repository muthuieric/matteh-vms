"use client";

import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";
import { PublicPage } from "@/components/PublicPage";
import { ActionButton } from "@/components/ui/action-button";

export default function OfflinePage() {
  const [online, setOnline] = useState(false);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  return (
    <PublicPage
      icon={<WifiOff aria-hidden="true" />}
      title={online ? "You are back online" : "No connection"}
      description={
        online
          ? "Go back to continue where you were."
          : "Visitors cannot be registered or checked out until the connection returns. Write visits on paper and enter them later."
      }
    >
      <ActionButton size="lg" className="w-full" onClick={() => window.history.back()}>
        Go back and try again
      </ActionButton>
      <p role="status" className="m-0 text-center text-sm text-[#4A5B70]">
        {online ? "Connection found." : "Waiting for a connection..."}
      </p>
    </PublicPage>
  );
}
