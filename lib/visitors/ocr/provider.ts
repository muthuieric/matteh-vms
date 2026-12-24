export type OcrProvider = "azure" | "google";

/**
 * The service that reads ID card photos. It is set here and not in an environment variable, so
 * that the consent text on the form always names the company that the photo is really sent to.
 * Before changing it, update /privacy and DATA_PROTECTION_COMPLIANCE.md as well.
 */
export const ID_SCAN_PROVIDER: OcrProvider = "azure";

const PROCESSORS: Record<OcrProvider, string> = {
  azure: "Microsoft (Azure AI Vision, North Europe)",
  google: "Google (Cloud Vision, European Union)",
};

/** As named to the visitor before a photo is sent. */
export const ID_SCAN_PROCESSOR = PROCESSORS[ID_SCAN_PROVIDER];
