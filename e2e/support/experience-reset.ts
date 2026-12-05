import { expect, type APIRequestContext } from "@playwright/test";
import { prodOrigin } from "./servers";

type AdminList = { items: { id: string; version: number }[]; orderVersion: number };

/**
 * Leaves no roles, through the admin API of the production server (`request` is signed in as the owner), and then
 * saves the empty order. Every one of those writes revalidates the `experience` cache tag (public reads, the
 * sidebar count, the SEO rule). Deleting rows straight from the database does not: a spec that seeded sample roles
 * (overview, profile) fills that cache, and a later direct delete (seo) leaves the count stale. The empty order save
 * revalidates even when the table is already empty.
 */
export async function clearExperienceThroughApi(request: APIRequestContext): Promise<void> {
  const read = async () => {
    const res = await request.get(`${prodOrigin}/api/admin/experience`);
    expect(res.status(), "GET /api/admin/experience").toBe(200);
    return (await res.json()) as AdminList;
  };
  for (const item of (await read()).items) {
    const res = await request.delete(`${prodOrigin}/api/admin/experience/${item.id}`, {
      headers: { origin: prodOrigin },
      data: { version: item.version },
    });
    expect(res.ok(), `DELETE role ${item.id}: ${res.status()}`).toBe(true);
  }
  const { items, orderVersion } = await read();
  expect(items).toEqual([]);
  const res = await request.put(`${prodOrigin}/api/admin/experience/order`, {
    headers: { origin: prodOrigin },
    data: { ids: [], version: orderVersion },
  });
  expect(res.ok(), `PUT /api/admin/experience/order: ${res.status()}`).toBe(true);
}
