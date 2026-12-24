/** A word on a photo. The four corners start at the top left of the upright text. */
export type OcrWord = {
  text: string;
  /** From 0 to 1. */
  confidence: number;
  corners: { x: number; y: number }[];
};

/** `reason` goes to the server log, so it only holds a status and the service's own code. */
export type OcrResult = { ok: true; words: OcrWord[] } | { ok: false; reason: string };

export type OcrReader = {
  isConfigured(): boolean;
  /** Sends the photo from memory. Rejects when the service cannot be reached in time. */
  read(image: Buffer, signal: AbortSignal): Promise<OcrResult>;
};
