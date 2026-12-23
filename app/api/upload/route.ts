import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/api-auth";
import { readImage, storeVisitorPhoto } from "@/lib/storage";
import { requireVisitorActor } from "@/lib/visitors/access";

/** Stores a visitor photo. The key is attached when the visitor is registered. */
export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const { companyId } = await requireVisitorActor(request, form.get("companyId"), {
      scope: "photo-upload",
      perMinute: 10,
    });
    const photoKey = await storeVisitorPhoto(companyId, await readImage(form.get("file")));
    return NextResponse.json({ success: true, photoKey }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error, "The photo could not be saved. Please try again.");
  }
}
