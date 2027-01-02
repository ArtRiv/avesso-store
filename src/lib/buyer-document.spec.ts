import { describe, expect, it } from "vitest";

import {
  bareDocument,
  formatDocument,
  hasDocumentShape,
  isBuyerDocument,
} from "./buyer-document";

describe("formatDocument", () => {
  it.each([
    ["529", "529"],
    ["5299", "529.9"],
    ["52998224725", "529.982.247-25"],
    ["112223330001", "11.222.333/0001"],
    ["11222333000181", "11.222.333/0001-81"],
    ["12abc34501de35", "12.ABC.345/01DE-35"],
    ["12a", "12.A"],
    ["529.982.247-25", "529.982.247-25"],
    ["112223330001819999", "11.222.333/0001-81"],
  ])("masks %s as %s", (typed, shown) => {
    expect(formatDocument(typed)).toBe(shown);
  });
});

describe("isBuyerDocument", () => {
  it.each(["52998224725", "11222333000181", "12ABC34501DE35"])(
    "accepts %s",
    (document) => {
      expect(isBuyerDocument(document)).toBe(true);
    },
  );

  it.each([
    "",
    "52998224724",
    "11111111111",
    "11222333000180",
    "00000000000000",
    "12ABC34501DE36",
    "12ABC34501DEAB",
    "5299822472",
  ])("refuses %s", (document) => {
    expect(isBuyerDocument(document)).toBe(false);
  });
});

it("sends the document bare and in capitals", () => {
  expect(bareDocument(" 12.abc.345/01de-35 ")).toBe("12ABC34501DE35");
});

it("knows the shape without judging the check digits", () => {
  expect(hasDocumentShape("52998224724")).toBe(true);
  expect(hasDocumentShape("ABC98224724")).toBe(false);
  expect(hasDocumentShape("529982247")).toBe(false);
});
