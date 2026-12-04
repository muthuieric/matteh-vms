"use client";

import React from "react";
import { isLockBrokenError } from "@/lib/supabase-error-handler";

/**
 * SupabaseLockErrorBoundary
 * ==========================
 *
 * A React Error Boundary that catches Supabase lock-broken AbortErrors thrown
 * during rendering / lifecycle methods and recovers by rendering its children
 * normally. This prevents a benign "Lock broken by another request with the
 * 'steal' option" error from unmounting the whole UI tree.
 *
 * Usage:
 *   <SupabaseLockErrorBoundary fallback={null}>
 *     {children}
 *   </SupabaseLockErrorBoundary>
 */
export class SupabaseLockErrorBoundary extends React.Component<
  {
    children: React.ReactNode;
    fallback?: React.ReactNode;
  },
  { error: Error | null }
> {
  state = { error: null };

  static getDerivedStateFromError(error: Error) {
    // Swallow the benign lock-broken error; keep rendering children.
    // Other errors are stored so the fallback can render.
    return { error: isLockBrokenError(error) ? null : error };
  }

  render() {
    if (this.state.error !== null) {
      return <>{this.props.fallback}</>;
    }
    return <>{this.props.children}</>;
  }
}
