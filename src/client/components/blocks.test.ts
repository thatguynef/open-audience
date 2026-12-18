import { describe, expect, it } from "vitest";
import { errorText, formatRate } from "./blocks";

describe("display text", () => {
  it("shows a small positive rate as <0.1%, not 0", () => {
    expect(formatRate(0.04)).toBe("<0.1%");
    expect(formatRate(0)).toBe("0.0%");
    expect(formatRate(1.26)).toBe("1.3%");
    expect(formatRate(null)).toBe("–");
  });

  it("shows a validation error's first issue", () => {
    const zod = new Error(
      JSON.stringify([
        { code: "too_small", path: ["name"], message: "Enter a name" },
      ]),
    );
    expect(errorText(zod)).toBe("Enter a name");
    expect(errorText(new Error("No project with that id."))).toBe(
      "No project with that id.",
    );
    expect(errorText("nope")).toBe("That didn't work. Try again.");
  });
});
