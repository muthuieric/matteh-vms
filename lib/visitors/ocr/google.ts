import { googleAccessToken, googleServiceAccount } from "@/lib/google-auth";
import type { OcrReader } from "@/lib/visitors/ocr/types";

// This endpoint processes the photo in the European Union only, and in memory.
const VISION_URL = "https://eu-vision.googleapis.com/v1";

type GoogleWord = {
  boundingBox?: { vertices?: { x?: number; y?: number }[] };
  symbols?: { text?: string; confidence?: number }[];
};
type GoogleResponse = {
  /** Set when Google refuses the whole request. */
  error?: { status?: string; details?: { reason?: string }[] };
  responses?: {
    error?: { code?: number };
    fullTextAnnotation?: {
      pages?: { blocks?: { paragraphs?: { words?: GoogleWord[] }[] }[] }[];
    };
  }[];
};

/** Google Cloud Vision. Not in use; see `ID_SCAN_PROVIDER`. */
export const googleReader: OcrReader = {
  isConfigured: () => googleServiceAccount() !== null,

  async read(image, signal) {
    const account = googleServiceAccount();
    if (!account) return { ok: false, reason: "not configured" };

    const token = await googleAccessToken(account, signal);
    const response = await fetch(
      `${VISION_URL}/projects/${encodeURIComponent(account.project_id)}/locations/eu/images:annotate`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          requests: [
            {
              image: { content: image.toString("base64") },
              features: [{ type: "DOCUMENT_TEXT_DETECTION" }],
            },
          ],
        }),
        signal,
      }
    );
    const body: GoogleResponse | null = await response.json().catch(() => null);
    const result = body?.responses?.[0];
    if (!response.ok || !result || result.error) {
      // For example BILLING_DISABLED or SERVICE_DISABLED.
      const reason =
        body?.error?.details?.find((detail) => detail.reason)?.reason ??
        body?.error?.status ??
        result?.error?.code ??
        "";
      return { ok: false, reason: `${response.status} ${reason}`.trim() };
    }

    const words = (result.fullTextAnnotation?.pages ?? [])
      .flatMap((page) => page.blocks ?? [])
      .flatMap((block) => block.paragraphs ?? [])
      .flatMap((paragraph) => paragraph.words ?? [])
      .map(({ symbols = [], boundingBox }) => ({
        text: symbols.map((symbol) => symbol.text ?? "").join(""),
        // Of the least certain character.
        confidence: Math.min(1, ...symbols.map((symbol) => symbol.confidence ?? 1)),
        // Google leaves out a coordinate that is 0.
        corners: (boundingBox?.vertices ?? []).map(({ x = 0, y = 0 }) => ({ x, y })),
      }));
    return { ok: true, words };
  },
};
