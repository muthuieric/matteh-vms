import { ApiAuthError } from "@/lib/api-auth";
import {
  describeMissingNumber,
  parseKenyanId,
  type ScannedId,
} from "@/lib/visitors/id-card-text";
import { azureReader } from "@/lib/visitors/ocr/azure";
import { googleReader } from "@/lib/visitors/ocr/google";
import { ID_SCAN_PROVIDER, type OcrProvider } from "@/lib/visitors/ocr/provider";
import type { OcrReader, OcrResult } from "@/lib/visitors/ocr/types";

// A visitor is waiting. Typing two fields is quicker than a longer wait.
const TIMEOUT_MS = 12_000;

const TYPE_INSTEAD = "Type the details below.";

const READERS: Record<OcrProvider, OcrReader> = { azure: azureReader, google: googleReader };
// Never falls back to another one: the visitor agreed to this one only.
const reader = READERS[ID_SCAN_PROVIDER];

export function isIdScanConfigured(): boolean {
  return reader.isConfigured();
}

/**
 * Reads the name and ID number from a photo of a Kenyan ID. The photo is only held in memory
 * and passed on in the request. Errors carry a message for the user; neither the photo nor the
 * text on it is ever logged.
 */
export async function scanKenyanId(image: { bytes: Buffer }): Promise<ScannedId> {
  const unavailable = `ID scanning is not available right now. ${TYPE_INSTEAD}`;

  let result: OcrResult;
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  try {
    result = await reader.read(image.bytes, signal);
  } catch (error) {
    console.error("ID scan service not reached:", error instanceof Error ? error.message : "");
    throw new ApiAuthError(
      signal.aborted ? `The ID scan took too long. ${TYPE_INSTEAD}` : unavailable,
      503
    );
  }
  if (!result.ok) {
    console.error(`ID scan service (${ID_SCAN_PROVIDER}) refused the request:`, result.reason);
    throw new ApiAuthError(unavailable, 503);
  }

  const found = parseKenyanId(result.words);
  if (result.words.length > 0 && !found) {
    throw new ApiAuthError(
      `This does not look like the front of a Kenyan national ID. ${TYPE_INSTEAD}`,
      422
    );
  }
  if (!found?.id_number) {
    console.warn("ID scan found no ID number.", describeMissingNumber(result.words));
  }
  if (!found?.full_name && !found?.id_number) {
    throw new ApiAuthError(
      "The card could not be read. Take a sharper photo without glare, or type the details below.",
      422
    );
  }
  return found;
}
