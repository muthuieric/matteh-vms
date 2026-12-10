"use client";

import React from "react";
import { isLockBrokenError } from "@/lib/supabase-error-handler";

export class SupabaseLockErrorBoundary extends React.Component<
  {
    children: React.ReactNode;
    fallback?: React.ReactNode;
  },
  { error: Error | null }
> {
  state = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error: isLockBrokenError(error) ? null : error };
  }

  render() {
    if (this.state.error !== null) {
      return <>{this.props.fallback}</>;
    }
    return <>{this.props.children}</>;
  }
}