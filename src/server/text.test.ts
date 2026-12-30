import { describe, expect, it } from "vitest";
import {
  applyVocabulary,
  countWords,
  fromLocalDateTime,
  localDateTime,
  tomorrowMorning,
} from "./text";

describe("applyVocabulary", () => {
  const entries = [
    { kind: "word", term: "Kestrel", replacement: null },
    { kind: "replacement", term: "my email", replacement: "dana@northwind.example" },
    { kind: "replacement", term: "email", replacement: "EMAIL" },
  ];

  it("fixes spelling and replaces whole phrases, case-insensitively", () => {
    expect(applyVocabulary("the kestrel launch. Send to My Email.", entries)).toBe(
      "the Kestrel launch. Send to dana@northwind.example.",
    );
  });

  it("leaves partial words alone", () => {
    expect(applyVocabulary("kestrels and emails", entries)).toBe("kestrels and emails");
  });

  it("never replaces inside a replacement", () => {
    expect(applyVocabulary("my email", entries)).toBe("dana@northwind.example");
  });
});

describe("time", () => {
  it("round-trips a local time across a zone", () => {
    const at = fromLocalDateTime("2030-03-05T09:00", "Europe/Berlin")!;
    expect(new Date(at).toISOString()).toBe("2030-03-05T08:00:00.000Z");
    expect(localDateTime(at, "Europe/Berlin")).toBe("2030-03-05T09:00");
  });

  it("finds 9:00 tomorrow in the member's zone", () => {
    const now = Date.parse("2030-07-01T23:30:00Z");
    expect(localDateTime(tomorrowMorning(now, "America/New_York"), "America/New_York")).toBe(
      "2030-07-02T09:00",
    );
  });

  it("counts words", () => {
    expect(countWords(" one two\nthree ")).toBe(3);
  });
});
