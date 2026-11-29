import { describe, expect, it } from "vitest";

import {
  buildProductCategorySections,
  getDefaultProductCategoryId,
  getNextProductCategoryKey,
  UNCATEGORIZED_PRODUCT_CATEGORY_KEY,
} from "./product-category-selection";

describe("getDefaultProductCategoryId", () => {
  it("selects the first child of the first ordered root category", () => {
    expect(
      getDefaultProductCategoryId([
        { id: "20", parentId: null, sortOrder: 2 },
        { id: "21", parentId: "20", sortOrder: 1 },
        { id: "11", parentId: null, sortOrder: 1 },
        { id: "12", parentId: "11", sortOrder: 2 },
        { id: "13", parentId: "11", sortOrder: 1 },
      ]),
    ).toBe("13");
  });

  it("uses a root directly when it has no children", () => {
    expect(
      getDefaultProductCategoryId([
        { id: "20", parentId: null, sortOrder: 2 },
        { id: "11", parentId: null, sortOrder: 1 },
      ]),
    ).toBe("11");
  });

  it("returns null when the store has no categories", () => {
    expect(getDefaultProductCategoryId([])).toBeNull();
  });
});

describe("buildProductCategorySections", () => {
  it("orders sibling subcategories first, then advances to the next top-level category and uncategorized last", () => {
    const sections = buildProductCategorySections(
      [
        { id: "30", parentId: null, name: "日用", sortOrder: 2 },
        { id: "20", parentId: null, name: "零食", sortOrder: 1 },
        { id: "22", parentId: "20", name: "薯片", sortOrder: 1 },
        { id: "21", parentId: "20", name: "饼干", sortOrder: 0 },
        { id: "10", parentId: null, name: "饮料", sortOrder: 0 },
        { id: "12", parentId: "10", name: "碳酸", sortOrder: 1 },
        { id: "11", parentId: "10", name: "瓶装水", sortOrder: 0 },
      ],
      true,
    );

    expect(sections).toEqual([
      {
        key: "11",
        rootId: "10",
        rootName: "饮料",
        categoryId: "11",
        name: "瓶装水",
        isSubcategory: true,
        isUncategorized: false,
      },
      {
        key: "12",
        rootId: "10",
        rootName: "饮料",
        categoryId: "12",
        name: "碳酸",
        isSubcategory: true,
        isUncategorized: false,
      },
      {
        key: "21",
        rootId: "20",
        rootName: "零食",
        categoryId: "21",
        name: "饼干",
        isSubcategory: true,
        isUncategorized: false,
      },
      {
        key: "22",
        rootId: "20",
        rootName: "零食",
        categoryId: "22",
        name: "薯片",
        isSubcategory: true,
        isUncategorized: false,
      },
      {
        key: "30",
        rootId: "30",
        rootName: "日用",
        categoryId: "30",
        name: "日用",
        isSubcategory: false,
        isUncategorized: false,
      },
      {
        key: UNCATEGORIZED_PRODUCT_CATEGORY_KEY,
        rootId: null,
        rootName: "未分类",
        categoryId: null,
        name: "未分类",
        isSubcategory: false,
        isUncategorized: true,
      },
    ]);

    expect(getNextProductCategoryKey(sections, "11")).toBe("12");
    expect(getNextProductCategoryKey(sections, "12")).toBe("21");
    expect(getNextProductCategoryKey(sections, "21")).toBe("22");
    expect(getNextProductCategoryKey(sections, "22")).toBe("30");
    expect(getNextProductCategoryKey(sections, "30")).toBe(
      UNCATEGORIZED_PRODUCT_CATEGORY_KEY,
    );
    expect(
      getNextProductCategoryKey(sections, UNCATEGORIZED_PRODUCT_CATEGORY_KEY),
    ).toBeNull();
  });

  it("omits uncategorized when hasUncategorizedProducts is false", () => {
    const sections = buildProductCategorySections(
      [{ id: "10", parentId: null, name: "饮料", sortOrder: 0 }],
      false,
    );
    expect(sections.map((section) => section.key)).toEqual(["10"]);
    expect(getNextProductCategoryKey(sections, "10")).toBeNull();
  });
});
