import { db } from "~/db.server";

export const loader = async () => {
  try {
    await db.$queryRaw`SELECT 1`;
    return Response.json(
      {
        status: "ok",
        service: "accessledger",
        db: "connected",
        timestamp: new Date().toISOString(),
      },
      { status: 200 },
    );
  } catch (error) {
    return Response.json(
      {
        status: "error",
        service: "accessledger",
        db: "disconnected",
        message: error instanceof Error ? error.message : "Database unavailable",
      },
      { status: 503 },
    );
  }
};
