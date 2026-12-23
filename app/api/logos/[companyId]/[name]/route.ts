import { readCompanyLogo } from "@/lib/storage";
import { isUuid } from "@/lib/validation";

/** Company logos are public and never change: a new logo gets a new address. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ companyId: string; name: string }> }
) {
  const { companyId, name } = await params;
  if (!isUuid(companyId) || !/^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(name)) {
    return new Response("Not found", { status: 404 });
  }
  try {
    const logo = await readCompanyLogo(companyId, name);
    if (!logo) return new Response("Not found", { status: 404 });
    return new Response(logo.body, {
      headers: {
        "Content-Type": logo.mime,
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch (error) {
    console.error("Company logo could not be read:", error);
    return new Response("Unavailable", { status: 502 });
  }
}
