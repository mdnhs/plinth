import { customType, pgTable, text, timestamp } from "drizzle-orm/pg-core";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});

/** AES-256-GCM records (PLT-012): ciphertext plus the per-record iv and salt. */
export const secret = pgTable("secret", {
  key: text("key").primaryKey(),
  ciphertext: bytea("ciphertext").notNull(),
  iv: bytea("iv").notNull(),
  salt: bytea("salt").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});
