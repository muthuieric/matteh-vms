import type { OcrReader } from "@/lib/visitors/ocr/types";

const PATH = "/computervision/imageanalysis:analyze?api-version=2024-02-01&features=read";

type AzureResponse = {
  error?: { code?: string };
  readResult?: {
    blocks?: {
      lines?: {
        words?: {
          text?: string;
          confidence?: number;
          boundingPolygon?: { x?: number; y?: number }[];
        }[];
      }[];
    }[];
  };
};

function settings(): { url: URL; key: string } | null {
  const endpoint = process.env.AZURE_VISION_ENDPOINT?.trim();
  const key = process.env.AZURE_VISION_KEY?.trim();
  if (!endpoint || !key) return null;
  const url = URL.canParse(endpoint) ? new URL(PATH, endpoint) : null;
  if (url?.protocol !== "https:") {
    console.error("AZURE_VISION_ENDPOINT is not a valid https address.");
    return null;
  }
  return { url, key };
}

/** Azure AI Vision. The photo is processed in the region of the Azure resource. */
export const azureReader: OcrReader = {
  isConfigured: () => settings() !== null,

  async read(image, signal) {
    const azure = settings();
    if (!azure) return { ok: false, reason: "not configured" };

    const response = await fetch(azure.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/octet-stream",
        "Ocp-Apim-Subscription-Key": azure.key,
      },
      body: new Uint8Array(image),
      signal,
    });
    const body: AzureResponse | null = await response.json().catch(() => null);
    if (!response.ok || !body?.readResult) {
      return { ok: false, reason: `${response.status} ${body?.error?.code ?? ""}`.trim() };
    }

    const words = (body.readResult.blocks ?? [])
      .flatMap((block) => block.lines ?? [])
      .flatMap((line) => line.words ?? [])
      .map((word) => ({
        text: word.text ?? "",
        confidence: word.confidence ?? 0,
        corners: (word.boundingPolygon ?? []).map(({ x = 0, y = 0 }) => ({ x, y })),
      }));
    return { ok: true, words };
  },
};
