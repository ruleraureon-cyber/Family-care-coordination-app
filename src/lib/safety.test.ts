import { describe, it, expect } from "vitest";
import { findSecrets, findClinicalContent, needsSafetySignposting } from "./safety";

describe("findSecrets", () => {
  it.each([
    ["Door code is 4821", "a door, key-safe, alarm or PIN code"],
    ["keysafe 1234", "a door, key-safe, alarm or PIN code"],
    ["alarm code: 0000", "a door, key-safe, alarm or PIN code"],
    ["Password: hunter2", "a password"],
    ["sort code 12-34-56 account 12345678", "bank details"],
    ["card 4111 1111 1111 1111", "a card number"],
  ])("blocks %s", (text, reason) => {
    expect(findSecrets(text)).toBe(reason);
  });
  it.each(["Key is with the neighbour at number 12", "Ring the bell twice", "Phone 01234 567890", "", null])(
    "allows %s",
    (text) => expect(findSecrets(text)).toBeNull(),
  );
});

describe("findClinicalContent", () => {
  it("warns about medical detail", () => {
    expect(findClinicalContent("Takes 20mg twice a day")).toBe(true);
    expect(findClinicalContent("Her diagnosis came back")).toBe(true);
  });
  it("ignores ordinary coordination", () => {
    expect(findClinicalContent("Pick up the shopping on Tuesday")).toBe(false);
  });
});

describe("needsSafetySignposting", () => {
  it("signposts when danger words appear", () => {
    expect(needsSafetySignposting("I'm scared of him")).toBe(true);
    expect(needsSafetySignposting("Mum has fallen and can't get up")).toBe(true);
  });
  it("does not trigger on ordinary text", () => {
    expect(needsSafetySignposting("Bins go out on Thursday")).toBe(false);
  });
});
