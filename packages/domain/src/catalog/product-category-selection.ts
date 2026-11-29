export interface ProductCategorySelectionItem {
  id: string;
  parentId: string | null;
  sortOrder: number;
}

export interface ProductCategoryNamedItem extends ProductCategorySelectionItem {
  name: string;
}

export interface ProductCategorySectionDescriptor {
  key: string;
  rootId: string | null;
  rootName: string;
  categoryId: string | null;
  name: string;
  isSubcategory: boolean;
  isUncategorized: boolean;
}

export const UNCATEGORIZED_PRODUCT_CATEGORY_KEY = "uncategorized";

export function sortProductCategories<T extends ProductCategorySelectionItem>(
  categories: readonly T[],
): T[] {
  return [...categories].sort(
    (left, right) =>
      left.sortOrder - right.sortOrder || compareIds(left.id, right.id),
  );
}

export function getDefaultProductCategoryId(
  categories: readonly ProductCategorySelectionItem[],
): string | null {
  const ordered = sortProductCategories(categories);
  const firstRoot = ordered.find((category) => category.parentId === null);
  if (!firstRoot) return null;
  return (
    ordered.find((category) => category.parentId === firstRoot.id)?.id ??
    firstRoot.id
  );
}

export function buildProductCategorySections<
  T extends ProductCategoryNamedItem,
>(
  categories: readonly T[],
  hasUncategorizedProducts: boolean,
): ProductCategorySectionDescriptor[] {
  const ordered = sortProductCategories(categories);
  const roots = ordered.filter((category) => category.parentId === null);
  const childrenByRootId = new Map<string, T[]>();

  for (const category of ordered) {
    if (category.parentId === null) continue;
    const list = childrenByRootId.get(category.parentId);
    if (list) {
      list.push(category);
    } else {
      childrenByRootId.set(category.parentId, [category]);
    }
  }

  const sections: ProductCategorySectionDescriptor[] = [];
  for (const root of roots) {
    const children = childrenByRootId.get(root.id);
    if (children && children.length > 0) {
      for (const child of children) {
        sections.push({
          key: child.id,
          rootId: root.id,
          rootName: root.name,
          categoryId: child.id,
          name: child.name,
          isSubcategory: true,
          isUncategorized: false,
        });
      }
    } else {
      sections.push({
        key: root.id,
        rootId: root.id,
        rootName: root.name,
        categoryId: root.id,
        name: root.name,
        isSubcategory: false,
        isUncategorized: false,
      });
    }
  }

  if (hasUncategorizedProducts) {
    sections.push({
      key: UNCATEGORIZED_PRODUCT_CATEGORY_KEY,
      rootId: null,
      rootName: "未分类",
      categoryId: null,
      name: "未分类",
      isSubcategory: false,
      isUncategorized: true,
    });
  }

  return sections;
}

export function getNextProductCategoryKey(
  sections: readonly Pick<ProductCategorySectionDescriptor, "key">[],
  currentKey: string,
): string | null {
  const index = sections.findIndex((section) => section.key === currentKey);
  if (index < 0 || index + 1 >= sections.length) return null;
  return sections[index + 1]?.key ?? null;
}

function compareIds(left: string, right: string): number {
  const leftValue = BigInt(left);
  const rightValue = BigInt(right);
  return leftValue < rightValue ? -1 : leftValue > rightValue ? 1 : 0;
}
