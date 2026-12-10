import { notFound } from "next/navigation";

/**
 * Any admin path outside the route table (PGS-075, OD-219): renders the shell's `not-found.tsx` inside the admin
 * shell. A signed-out visitor is redirected to sign-in first (ADM-004). The status stays 200 (the shell streams first;
 * the known gap in docs/architecture.md "Admin 404").
 */
export default function AdminMissingPage(): never {
  notFound();
}
