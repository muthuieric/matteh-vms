import { ApiAuthError } from "@/lib/api-auth";
import { googleAccessToken, googleServiceAccount } from "@/lib/google-auth";
import { parseKenyanId, type ScannedId, type VisionWord } from "@/lib/visitors/id-card-text";

// This endpoint processes the photo in the European Union only, and in memory.
const VISION_URL = "https://eu-vision.googleapis.com/v1";
// A visitor is waiting. Typing two fields is quicker than a longer wait.
const TIMEOUT_MS = 12_000;

const TYPE_INSTEAD = "Type the details below.";

type VisionResponse = {
  /** Set when Google refuses the whole request. */
  error?: { status?: string; details?: { reason?: string }[] };
  responses?: {
    error?: { code?: number };
    fullTextAnnotation?: {
      pages?: { blocks?: { paragraphs?: { words?: VisionWord[] }[] }[] }[];
    };
  }[];
};

export function isIdScanConfigured(): boolean {
  return googleServiceAccount() !== null;
}

/**
 * Reads the name and ID number from a photo of a Kenyan ID with Google Cloud Vision. The photo
 * is only held in memory and passed on in the request. Errors carry a message for the user;
 * neither the photo nor the text on it is ever logged.
 */
export async function scanKenyanId(image: { bytes: Buffer }): Promise<ScannedId> {
  const unavailable = `ID scanning is not available right now. ${TYPE_INSTEAD}`;
  const account = googleServiceAccount();
  if (!account) throw new ApiAuthError(unavailable, 503);

  let response: Response;
  let body: VisionResponse | null;
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  try {
    const token = await googleAccessToken(account, signal);
    response = await fetch(
      `${VISION_URL}/projects/${encodeURIComponent(account.project_id)}/locations/eu/images:annotate`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          requests: [
            {
              image: { content: image.bytes.toString("base64") },
              features: [{ type: "DOCUMENT_TEXT_DETECTION" }],
            },
          ],
        }),
        signal,
      }
    );
    body = await response.json().catch(() => null);
  } catch (error) {
    console.error("ID scan service not reached:", error instanceof Error ? error.message : "");
    throw new ApiAuthError(
      signal.aborted ? `The ID scan took too long. ${TYPE_INSTEAD}` : unavailable,
      503
    );
  }

  const result = body?.responses?.[0];
  if (!response.ok || !result || result.error) {
    // Only Google's fixed codes, for example BILLING_DISABLED or SERVICE_DISABLED.
    const reason =
      body?.error?.details?.find((detail) => detail.reason)?.reason ?? body?.error?.status;
    console.error(
      "ID scan service refused the request:",
      response.status,
      reason ?? result?.error?.code ?? ""
    );
    throw new ApiAuthError(unavailable, 503);
  }

  const words = (result.fullTextAnnotation?.pages ?? [])
    .flatMap((page) => page.blocks ?? [])
    .flatMap((block) => block.paragraphs ?? [])
    .flatMap((paragraph) => paragraph.words ?? []);
  const found = parseKenyanId(words);
  if (words.length > 0 && !found) {
    throw new ApiAuthError(
      `This does not look like the front of a Kenyan national ID. ${TYPE_INSTEAD}`,
      422
    );
  }
  if (!found?.full_name && !found?.id_number) {
    throw new ApiAuthError(
      "The card could not be read. Take a sharper photo without glare, or type the details below.",
      422
    );
  }
  return found;
}
