"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { isCompanyLocked } from "@/lib/company-access";
import { supabase } from "@/lib/supabase";
import { isLockBrokenError } from "@/lib/supabase-error-handler";

export interface UserProfile {
  id: string;
  role: string | null;
  company_id: string | null;
  gate_id?: string | null;
  full_name?: string | null;
  email?: string | null;
  phone?: string | null;
  is_archived?: boolean | null;
  is_compromised?: boolean | null;
  must_change_password?: boolean | null;
}

export interface CompanyRecord {
  id: string;
  name: string;
  address?: string | null;
  logo_url?: string | null;
  status?: string | null;
  is_locked?: boolean | null;
  hard_locked?: boolean | null;
  require_photo?: boolean | null;
  ask_phone?: boolean | null;
  ask_id?: boolean | null;
  ask_host?: boolean | null;
  ask_purpose?: boolean | null;
  ask_vehicle?: boolean | null;
  custom_fields?: { id: string; label: string; active: boolean }[] | null;
  subscription_status?: string | null;
  trial_ends_at?: string | null;
}

export interface UseCompanyProfileResult {
  user: User | null;
  profile: UserProfile | null;
  company: CompanyRecord | null;
  companyId: string | null;
  isLocked: boolean;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

export function useCompanyProfileState(): UseCompanyProfileResult {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [company, setCompany] = useState<CompanyRecord | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const requestIdRef = useRef(0);
  const mountedRef = useRef(true);
  const lastSignedInUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadProfileAndCompany = useCallback(async () => {
    const currentRequestId = ++requestIdRef.current;

    if (mountedRef.current) {
      setLoading(true);
      setError(null);
    }

    try {
      const {
        data: { user: authUser },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError) throw userError;

      if (!authUser) {
        if (mountedRef.current && requestIdRef.current === currentRequestId) {
          setUser(null);
          setProfile(null);
          setCompany(null);
          setLoading(false);
        }
        return;
      }

      const { data: profileRow, error: profileError } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", authUser.id)
        .maybeSingle();

      if (profileError) throw profileError;

      const typedProfile = (profileRow as UserProfile | null) ?? null;
      const resolvedCompanyId = typedProfile?.company_id ?? null;

      let typedCompany: CompanyRecord | null = null;
      if (resolvedCompanyId) {
        const { data: companyRow, error: companyError } = await supabase
          .from("companies")
          .select("*")
          .eq("id", resolvedCompanyId)
          .maybeSingle();

        if (companyError) throw companyError;
        typedCompany = (companyRow as CompanyRecord | null) ?? null;
      }

      if (mountedRef.current && requestIdRef.current === currentRequestId) {
        setUser(authUser);
        setProfile(typedProfile);
        setCompany(typedCompany);
        setError(null);
        lastSignedInUserIdRef.current = authUser.id;
      }
    } catch (err: unknown) {
      if (isLockBrokenError(err)) {
        if (mountedRef.current && requestIdRef.current === currentRequestId) {
          setLoading(false);
        }
        return;
      }

      const message =
        err instanceof Error ? err.message : "Failed to load company profile.";
      if (mountedRef.current && requestIdRef.current === currentRequestId) {
        setError(message);
      }
    } finally {
      if (mountedRef.current && requestIdRef.current === currentRequestId) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadProfileAndCompany();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!session?.user) {
        lastSignedInUserIdRef.current = null;
        if (mountedRef.current) {
          setUser(null);
          setProfile(null);
          setCompany(null);
          setError(null);
          setLoading(false);
        }
        return;
      }

      if (event === "INITIAL_SESSION" || event === "TOKEN_REFRESHED") return;

      // Avoid redundant refetch when a silent SIGNED_IN fires for the same user
      // whose profile/company is already cached (provider persists across
      // sub-route navigation via the dashboard layout).
      if (
        event === "SIGNED_IN" &&
        session?.user &&
        lastSignedInUserIdRef.current === session.user.id
      ) {
        return;
      }

      void loadProfileAndCompany();
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [loadProfileAndCompany]);

  const companyId = profile?.company_id ?? company?.id ?? null;
  const isLocked = isCompanyLocked(company);

  return {
    user,
    profile,
    company,
    companyId,
    isLocked,
    loading,
    error,
    refresh: loadProfileAndCompany,
  };
}