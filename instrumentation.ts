export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { isAdminEmailOtpEnabled } = await import("@/lib/auth/otp");
  if (!isAdminEmailOtpEnabled()) {
    const { OTP_DISABLED_WARNING } = await import("@/lib/auth/otp-bypass");
    console.error(OTP_DISABLED_WARNING);
  }
}
