import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "@/shared/ui/toast";
import { getToasts } from "@/shared/ui/toast/toast-store";
import { showApiErrorToast } from "../lib/api-error-toast";

beforeEach(() => toast.dismissAll());

describe("showApiErrorToast", () => {
  it("[ADM-065] version_conflict shows the OD-60 error toast with Reload", () => {
    const reload = vi.fn();
    showApiErrorToast({ ok: false, kind: "version_conflict", message: "x" }, { onReload: reload });
    const [item] = getToasts();
    expect(item).toMatchObject({
      type: "error",
      title: "These settings changed in another tab. Reload to see the latest.",
      action: { label: "Reload" },
    });
    item!.action!.onClick();
    expect(reload).toHaveBeenCalled();
  });

  it("[ADM-065] version_conflict names what changed when the caller says so", () => {
    showApiErrorToast(
      { ok: false, kind: "version_conflict", message: "x" },
      { subject: "This role" },
    );
    expect(getToasts()[0]!.title).toBe(
      "This role changed in another tab. Reload to see the latest.",
    );
  });

  it("[ADM-065] rate_limited states the wait from retry-after, rounded up to minutes", () => {
    showApiErrorToast({ ok: false, kind: "rate_limited", retryAfterSeconds: 61 });
    expect(getToasts()[0]).toMatchObject({
      type: "error",
      title: "Too many attempts. Try again in 2 minutes.",
    });
    toast.dismissAll();
    showApiErrorToast({ ok: false, kind: "rate_limited", retryAfterSeconds: 30 });
    expect(getToasts()[0]!.title).toBe("Too many attempts. Try again in 1 minute.");
  });

  it("[ADM-065] 500 and network failures show Couldn't save changes with Retry", () => {
    const retry = vi.fn();
    showApiErrorToast({ ok: false, kind: "network" }, { onRetry: retry });
    showApiErrorToast(
      { ok: false, kind: "error", status: 500, code: "internal", message: "x" },
      { onRetry: retry },
    );
    const items = getToasts();
    expect(items).toHaveLength(2);
    for (const item of items) {
      expect(item).toMatchObject({
        type: "error",
        title: "Couldn't save changes",
        description: "Check your connection and try again.",
        action: { label: "Retry" },
      });
    }
    items[0]!.action!.onClick();
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it("[ADM-065] validation and unauthorized results show no toast (fields and redirect handle them)", () => {
    showApiErrorToast({ ok: false, kind: "validation", fieldErrors: {} });
    showApiErrorToast({ ok: false, kind: "unauthorized" });
    expect(getToasts()).toHaveLength(0);
  });
});
