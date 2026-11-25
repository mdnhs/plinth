import type { StorageDriver, StorageTestResult } from "./driver";

export type FakeStorage = StorageDriver & {
  objects: Map<string, { body: Uint8Array; contentType: string }>;
  presigned: { key: string; contentType: string; maxBytes: number }[];
};

/** In-memory driver for tests (MED-006). */
export function createFakeStorage(options: { testResult?: StorageTestResult } = {}): FakeStorage {
  const objects = new Map<string, { body: Uint8Array; contentType: string }>();
  const presigned: FakeStorage["presigned"] = [];
  return {
    objects,
    presigned,
    async presignPut(input) {
      presigned.push(input);
      return {
        url: `https://fake-storage.test/${input.key}?expires=600`,
        headers: { "Content-Type": input.contentType },
      };
    },
    async get(key) {
      return objects.get(key) ?? null;
    },
    async put(key, body, contentType) {
      objects.set(key, { body, contentType });
    },
    async delete(key) {
      objects.delete(key);
    },
    publicUrl: (key) => `https://cdn.fake.test/${key}`,
    async test() {
      return options.testResult ?? { ok: true };
    },
  };
}
