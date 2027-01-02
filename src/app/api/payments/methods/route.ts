import { NextResponse } from "next/server";

import { errorResponse } from "@/lib/auth/api-response";
import { listPaymentMethods } from "@/lib/payment-methods";

/** The methods read again, when the page's answer failed or went stale. */
export async function GET() {
  try {
    return NextResponse.json(await listPaymentMethods());
  } catch (error) {
    return errorResponse(error, {});
  }
}
