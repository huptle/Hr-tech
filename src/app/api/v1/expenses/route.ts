// NUI-9: claims, travel requests and advances for the new UI's Travel and expenses screens.
import { NextResponse } from "next/server";
import { apiError, apiUser } from "@/lib/api-user";
import { FrappeError } from "@/lib/frappe";
import { expensesData } from "@/lib/expenses";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await apiUser();
  if (user instanceof NextResponse) return user;
  try {
    return NextResponse.json(await expensesData(user.email));
  } catch (err) {
    if (err instanceof FrappeError) return apiError(err.message, err.status);
    console.error("[api/v1/expenses]", err);
    return apiError("Something went wrong.", 500);
  }
}
