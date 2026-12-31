import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  getMemberName,
  getMemberSecondary,
  usernameStatusMessage,
  validateDisplayName,
} from "./memberDisplay";

describe("getMemberName", () => {
  it("returns the trimmed display name when set", () => {
    assert.equal(
      getMemberName({ displayName: "  Dylan S.  ", handle: "dylan_s" }),
      "Dylan S.",
    );
  });

  it("keeps a multi-word display name intact", () => {
    assert.equal(
      getMemberName({ displayName: "The Bike Guy", handle: "sean" }),
      "The Bike Guy",
    );
  });

  it("falls back to the username with the first letter capitalized", () => {
    assert.equal(getMemberName({ handle: "sean" }), "Sean");
    assert.equal(getMemberName({ handle: "@sean" }), "Sean");
  });

  it("never puts @ in the primary label", () => {
    const name = getMemberName({ handle: "sean" });
    assert.equal(name.startsWith("@"), false);
    assert.equal(getMemberName({ displayName: "", handle: "sean", name: "@sean" }), "Sean");
  });

  it("does not split a display name on spaces", () => {
    assert.equal(
      getMemberName({ displayName: "The Bike Guy", handle: "bikeguy" }),
      "The Bike Guy",
    );
  });
});

describe("getMemberSecondary", () => {
  it("shows @handle even when there is no display name", () => {
    assert.equal(getMemberSecondary({ handle: "sean" }), "@sean");
  });

  it("omits a missing location and its separator", () => {
    assert.equal(
      getMemberSecondary({ displayName: "Dylan S.", handle: "dylan_s" }),
      "@dylan_s",
    );
  });

  it("joins handle and location when both exist", () => {
    assert.equal(
      getMemberSecondary({
        displayName: "Dylan S.",
        handle: "dylan_s",
        loc: "San Jose, CA",
      }),
      "@dylan_s · San Jose, CA",
    );
  });
});

describe("validateDisplayName", () => {
  it("rejects blank values", () => {
    assert.throws(() => validateDisplayName("   "), /required/i);
  });

  it("trims and keeps spaces and capitals", () => {
    assert.equal(validateDisplayName("  The Bike Guy  "), "The Bike Guy");
  });
});

describe("usernameStatusMessage", () => {
  it("never shows Available for the member's saved username", () => {
    assert.equal(
      usernameStatusMessage({
        handle: "dylan_s",
        currentHandle: "dylan_s",
        available: true,
      }),
      "Your current username · cyclefound.com/@dylan_s",
    );
  });

  it("compares usernames as lowercase", () => {
    assert.equal(
      usernameStatusMessage({
        handle: "Dylan_S",
        currentHandle: "@dylan_s",
        available: true,
      }),
      "Your current username · cyclefound.com/@dylan_s",
    );
  });

  it("shows Available for a free username that is not the saved one", () => {
    assert.equal(
      usernameStatusMessage({
        handle: "new_rider",
        currentHandle: "dylan_s",
        available: true,
      }),
      "✓ Available · cyclefound.com/@new_rider",
    );
  });
});
