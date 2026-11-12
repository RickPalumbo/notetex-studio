import { NextResponse } from "next/server";
import { PRICING_CATALOG, createDefaultBillingState } from "@notetex/shared-ast";
import { getBillingState, mutateBillingState } from "@/lib/store";

export async function GET() {
  const billing = await getBillingState();
  return NextResponse.json({
    billing,
    catalog: PRICING_CATALOG,
    stripeLiveMode: Boolean(process.env.STRIPE_SECRET_KEY),
  });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      action:
        | "upgrade_pro"
        | "downgrade_free"
        | "buy_pack_100"
        | "buy_pack_300"
        | "reset_demo";
    };

    const updated = await mutateBillingState((curr) => {
      const now = new Date().toISOString();
      switch (body.action) {
        case "upgrade_pro":
          return {
            ...curr,
            plan: "student_pro",
            monthlyCreditsLimit: 250,
            unlockedDocsityExports: true,
            updatedAt: now,
          };
        case "downgrade_free":
          return {
            ...curr,
            plan: "free",
            monthlyCreditsLimit: 10,
            monthlyCreditsUsed: Math.min(curr.monthlyCreditsUsed, 10),
            unlockedDocsityExports: curr.examPacksPurchased > 0,
            updatedAt: now,
          };
        case "buy_pack_100":
          return {
            ...curr,
            bonusCredits: curr.bonusCredits + 100,
            examPacksPurchased: curr.examPacksPurchased + 1,
            unlockedDocsityExports: true,
            updatedAt: now,
          };
        case "buy_pack_300":
          return {
            ...curr,
            bonusCredits: curr.bonusCredits + 300,
            examPacksPurchased: curr.examPacksPurchased + 1,
            unlockedDocsityExports: true,
            updatedAt: now,
          };
        case "reset_demo":
          return createDefaultBillingState();
      }
    });

    return NextResponse.json({
      billing: updated,
      sandboxMode: !process.env.STRIPE_SECRET_KEY,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Errore aggiornamento piano" },
      { status: 400 }
    );
  }
}
