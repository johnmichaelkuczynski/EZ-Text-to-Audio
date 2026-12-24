import { Router, type IRouter } from "express";
import { eq, sql } from "drizzle-orm";
import { countersTable, db } from "@workspace/db";

const router: IRouter = Router();
const NAME = "visitors";

router.get("/visits", async (_req, res) => {
  const [row] = await db.select().from(countersTable).where(eq(countersTable.name, NAME));
  res.set("Cache-Control", "no-store").json({ count: row?.value ?? 0 });
});

router.post("/visits", async (_req, res) => {
  // A single statement, so simultaneous visitors are all counted.
  const [row] = await db
    .insert(countersTable)
    .values({ name: NAME, value: 1 })
    .onConflictDoUpdate({
      target: countersTable.name,
      set: { value: sql`${countersTable.value} + 1` },
    })
    .returning();
  res.json({ count: row!.value });
});

export default router;
