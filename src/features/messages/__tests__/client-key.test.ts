import { describe, expect, it } from "vitest";
import { contactClientKey } from "../lib/client-key";

describe("contactClientKey", () => {
  it("[MSG-022] IPv4 as given, IPv6 by its /64, IPv4-mapped IPv6 as IPv4", () => {
    expect(contactClientKey("203.0.113.7")).toBe("203.0.113.7");
    expect(contactClientKey("2001:db8:1:2:aaaa::1")).toBe("2001:db8:1:2::/64");
    expect(contactClientKey("::ffff:203.0.113.7")).toBe("203.0.113.7");
  });

  it("[MSG-022] an IPv4 tail counts only after a ':' boundary (a hextet like 'a1' is not part of it)", () => {
    // "::a1.2.3.4" is not an address: without the boundary its "1.2.3.4" tail was read as an embedded IPv4.
    expect(contactClientKey("::a1.2.3.4")).toBe("::a1.2.3.4");
    expect(contactClientKey("2001:db8::192.0.2.1")).toBe("2001:db8:0:0::/64");
  });

  it("[MSG-022] a port never buys a fresh budget: '[v6]:port' keys by the /64 and 'v4:port' by the address", () => {
    expect(contactClientKey("[2001:db8:1:2::1]:443")).toBe("2001:db8:1:2::/64");
    expect(contactClientKey("[2001:db8:1:2::1]:50000")).toBe("2001:db8:1:2::/64");
    expect(contactClientKey("[2001:db8:1:2::1]")).toBe("2001:db8:1:2::/64");
    expect(contactClientKey("203.0.113.7:8080")).toBe("203.0.113.7");
  });
});
