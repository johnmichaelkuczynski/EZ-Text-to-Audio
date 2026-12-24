import { bigint, pgTable, text } from "drizzle-orm/pg-core";

export const countersTable = pgTable("counters", {
  name: text("name").primaryKey(),
  value: bigint("value", { mode: "number" }).notNull().default(0),
});
