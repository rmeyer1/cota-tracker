import { describe, expect, it } from "vitest";
import { formatRouteLongName } from "../../client/src/domain/routeName";

describe("route long name display", () => {
  it("title-cases uppercase GTFS long names while keeping acronyms", () => {
    expect(formatRouteLongName("HILLIARD-OSU")).toBe("Hilliard-OSU");
    expect(formatRouteLongName("KENNY/LIVINGSTON")).toBe("Kenny/Livingston");
    expect(formatRouteLongName("OSU-RICKENBACKER")).toBe("OSU-Rickenbacker");
    expect(formatRouteLongName("CMAX")).toBe("CMAX");
    expect(formatRouteLongName("SMARTRIDE NEW ALBANY - RED")).toBe(
      "SMARTRIDE New Albany - Red"
    );
  });

  it("keeps direction letters, road abbreviations and ordinals readable", () => {
    expect(formatRouteLongName("E MAIN/N HIGH")).toBe("E Main/N High");
    expect(formatRouteLongName("W 5TH AVE/REFUGEE")).toBe("W 5th Ave/Refugee");
    expect(formatRouteLongName("HAMILTON RD")).toBe("Hamilton RD");
    expect(formatRouteLongName("ARLINGTON/1ST AVE")).toBe("Arlington/1st Ave");
  });

  it("leaves mixed-case, empty and lowercase names untouched", () => {
    expect(formatRouteLongName("COTA AirConnect")).toBe("COTA AirConnect");
    expect(formatRouteLongName("Hilliard-OSU")).toBe("Hilliard-OSU");
    expect(formatRouteLongName("  ")).toBe("");
  });
});
