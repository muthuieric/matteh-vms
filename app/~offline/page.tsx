"use client";

import { useEffect, useState } from "react";
import { RefreshCw, WifiOff, Loader2, Shield } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

export default function OfflinePage() {
  const [online, setOnline] = useState(false);

  useEffect(() => {
    const updateOnline = () => setOnline(navigator.onLine);
    updateOnline();
    window.addEventListener("online", updateOnline);
    window.addEventListener("offline", updateOnline);
    return () => {
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOnline);
    };
  }, []);

  const handleReload = () => window.location.reload();

  return (
    <div className="min-h-screen flex items-center justify-center bg-zinc-50 p-4">
      <Card className="max-w-md w-full shadow-lg">
        <CardHeader className="text-center">
          <div className="mx-auto w-16 h-16 rounded-full bg-zinc-100 flex items-center justify-center mb-3">
            <WifiOff className="w-8 h-8 text-zinc-500" />
          </div>
          <CardTitle className="text-xl">No Internet Connection</CardTitle>
          <CardDescription>
            You are currently offline. Some features may be unavailable.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 pt-4">
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-center">
            <Shield className="w-5 h-5 text-amber-600 mx-auto mb-2" />
            <p className="text-sm font-medium text-amber-800">Guard Check-ins Are Cached</p>
            <p className="text-xs text-amber-700 mt-1">
              Visitor registrations and check-outs are saved locally and will sync automatically when connectivity returns.
            </p>
          </div>
          <div className="flex gap-2">
            <Button className="flex-1" onClick={handleReload} disabled={!online}>
              {online ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Reloading...
                </>
              ) : (
                <>
                  <RefreshCw className="w-4 h-4 mr-2" />
                  Try Again
                </>
              )}
            </Button>
          </div>
          <p className="text-xs text-center text-zinc-400">
            {online ? "Connection restored. Reloading..." : "Waiting for connection..."}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}