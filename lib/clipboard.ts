export async function copyTextToClipboard(text: string): Promise<boolean> {
  // Try modern clipboard API first (requires secure context)
  if (typeof navigator !== "undefined" && navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (err) {
      // Fall through to legacy fallback
      console.warn("Modern clipboard API failed, falling back to textarea:", err);
    }
  }

  // Legacy fallback: hidden textarea approach
  try {
    const textArea = document.createElement("textarea");
    textArea.value = text;

    // Avoid flash of unstyled content by positioning off-screen
    textArea.style.position = "fixed";
    textArea.style.left = "-9999px";
    textArea.style.top = "-9999px";

    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();

    try {
      document.execCommand("copy");
      document.body.removeChild(textArea);
      return true;
    } catch (err) {
      document.body.removeChild(textArea);
      return false;
    }
  } catch (err) {
    return false;
  }
}