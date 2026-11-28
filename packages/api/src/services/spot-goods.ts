import { createClient } from "@connectrpc/connect";
import type { Timestamp } from "@bufbuild/protobuf/wkt";
import type { ProductTemplate } from "../gen/sast/sastshopv2/catalog/v1/product_template_pb";
import type {
  SpotGoodsBrief as ProtoSpotGoodsBrief,
  SpotGoodsDetail as ProtoSpotGoodsDetail,
} from "../gen/sast/sastshopv2/spot/v1/spot_goods_pb";
import { SpotGoodsService } from "../gen/sast/sastshopv2/spot/v1/spot_goods_service_pb";
import { resolveDataSource, type ServiceOptions } from "../data-source";
import { FeatureUnavailableError, ValidationError } from "../errors";
import { createLocalTransport, requestLocal } from "../local-connect";
import { formatProtoTimestamp, parseProtoTimestamp } from "../proto-timestamp";
import { createPageResult } from "../pagination";
import { listStores, type Store } from "./catalog";

const MAX_SIGNED_INT64 = 9223372036854775807n;
const MAX_SIGNED_INT32 = 2147483647;
const MAX_SPOT_STOCK = 999;

export interface SpotProductTemplate {
  id: string;
  title: string;
  description: string;
  priceCents: number;
  storeId: string;
  mainImageUrl: string;
  barcode: string;
  updatedAt: string | null;
}

export interface SpotGoods {
  id: string;
  product: SpotProductTemplate;
  salePriceCents: number;
  stock: number;
  sellerId: string;
  sellerName: string;
  sellerAvatarUrl: string;
  storeName?: string;
  updatedAt: string;
}

export interface SpotGoodsBrief {
  id: string;
  stock: number;
  product: SpotProductTemplate;
  salePriceCents: number;
  updatedAt: string | null;
  store: Store;
}

export interface ListSpotGoodsResult {
  goods: SpotGoodsBrief[];
  currentPage: number;
  totalCount: number;
  pageSize: number;
}

export interface ListSellerSpotGoodsInput {
  sellerId: string;
  page?: number;
  pageSize?: number;
}

export interface ListSellerSpotGoodsResult {
  goods: SpotGoods[];
  currentPage: number;
  pageSize: number;
  totalCount: number;
}

export async function listSellerSpotGoods(
  input: ListSellerSpotGoodsInput,
  options: ServiceOptions = {},
): Promise<ListSellerSpotGoodsResult> {
  const sellerId = parseInt64(input.sellerId, "卖家 ID 不正确").toString();
  const page = parsePositiveInt32(input.page ?? 1, "页码不正确");
  const pageSize = parsePositiveInt32(input.pageSize ?? 20, "每页数量不正确");
  if (pageSize > 100) throw new ValidationError("每页数量不能超过 100");
  const dataSource = resolveDataSource(options);
  if (dataSource !== "mock" && dataSource !== "local") {
    throw new FeatureUnavailableError("listSellerSpotGoods");
  }
  const client = createClient(SpotGoodsService, createLocalTransport(options));
  const response = await requestLocal("listSellerSpotGoods", () =>
    client.listMySpotGoods({ page, pageSize }),
  );
  const goods = response.spotGoodsList.map(mapSpotGoodsDetail);
  if (goods.some((item) => item.sellerId !== sellerId)) {
    throw new FeatureUnavailableError("listSellerSpotGoods.seller");
  }
  const result = createPageResult({
    items: goods,
    currentPage: response.currentPage,
    pageSize,
    totalCount: response.totalCount,
    expectedPage: page,
    feature: "listSellerSpotGoods",
  });
  return {
    goods: result.items,
    currentPage: result.currentPage,
    pageSize: result.pageSize,
    totalCount: result.totalCount,
  };
}

export interface CreateSpotGoodsInput {
  productTemplateId: string;
  salePriceCents: number;
  stockTotal: number;
  productTemplateUpdatedAt: TimestampInput;
}

export interface UpdateSpotGoodsPriceInput {
  spotGoodsId: string;
  newSalePriceCents: number;
  updatedAt: string;
}

export interface UpdateSpotGoodsStockInput {
  spotGoodsId: string;
  newStock: number;
  updatedAt: string;
}

export class UpdatedSpotGoodsRefreshError extends Error {
  readonly spotGoodsId: string;

  constructor(spotGoodsId: string, cause: unknown) {
    super("商品已保存，最新信息加载失败，请刷新后继续", { cause });
    this.name = "UpdatedSpotGoodsRefreshError";
    this.spotGoodsId = spotGoodsId;
  }
}

export async function updateSpotGoodsPrice(
  input: UpdateSpotGoodsPriceInput,
  options: ServiceOptions = {},
): Promise<SpotGoods> {
  const spotGoodsId = parseInt64(input.spotGoodsId, "现货商品 ID 不正确");
  const newSalePriceCents = parsePositiveInt32(
    input.newSalePriceCents,
    "现货售价不正确",
  );
  const updatedAt = parseProtoTimestamp(input.updatedAt, "商品更新时间不正确");
  const dataSource = resolveDataSource(options);
  if (dataSource !== "mock" && dataSource !== "local") {
    throw new FeatureUnavailableError("updateSpotGoodsPrice");
  }
  const client = createClient(SpotGoodsService, createLocalTransport(options));
  await requestLocal("updateSpotGoodsPrice", () =>
    client.updateSpotGoodsPrice({ spotGoodsId, newSalePriceCents, updatedAt }),
  );
  return refreshUpdatedSpotGoods(input.spotGoodsId, options);
}

export async function updateSpotGoodsStock(
  input: UpdateSpotGoodsStockInput,
  options: ServiceOptions = {},
): Promise<SpotGoods> {
  const spotGoodsId = parseInt64(input.spotGoodsId, "现货商品 ID 不正确");
  if (
    !Number.isInteger(input.newStock) ||
    input.newStock < -1 ||
    input.newStock > MAX_SPOT_STOCK
  ) {
    throw new ValidationError("现货库存不正确");
  }
  const updatedAt = parseProtoTimestamp(input.updatedAt, "商品更新时间不正确");
  const dataSource = resolveDataSource(options);
  if (dataSource !== "mock" && dataSource !== "local") {
    throw new FeatureUnavailableError("updateSpotGoodsStock");
  }
  const client = createClient(SpotGoodsService, createLocalTransport(options));
  await requestLocal("updateSpotGoodsStock", () =>
    client.updateSpotGoodsStock({
      spotGoodsId,
      newStock: input.newStock,
      updatedAt,
    }),
  );
  return refreshUpdatedSpotGoods(input.spotGoodsId, options);
}

async function refreshUpdatedSpotGoods(
  id: string,
  options: ServiceOptions,
): Promise<SpotGoods> {
  try {
    return await getSpotGoods(id, options);
  } catch (error) {
    throw new UpdatedSpotGoodsRefreshError(id, error);
  }
}

export async function listSpotGoods(
  options: ServiceOptions & {
    storeId?: string;
    page?: number;
    pageSize?: number;
    keyword?: string;
  } = {},
): Promise<ListSpotGoodsResult> {
  const dataSource = resolveDataSource(options);

  if (dataSource === "mock" || dataSource === "local") {
    const storeId = parseStoreFilter(options.storeId);
    const keyword = (options.keyword ?? "").trim();
    if ([...keyword].length > 200) {
      throw new ValidationError("搜索关键词不能超过 200 个字符");
    }
    const page = parsePositiveInt32(options.page ?? 1, "页码不正确");
    const pageSize = parsePositiveInt32(
      options.pageSize ?? 30,
      "每页数量不正确",
    );
    const client = createClient(
      SpotGoodsService,
      createLocalTransport(options),
    );
    const response = await requestLocal("listSpotGoods", () =>
      client.listSpotGoods({ storeId, page, pageSize, keyword }),
    );
    if (
      !Number.isInteger(response.currentPage) ||
      response.currentPage !== page ||
      !Number.isInteger(response.totalCount) ||
      response.spotGoodsList.length > pageSize ||
      (response.spotGoodsList.length > 0 &&
        response.totalCount <
          (page - 1) * pageSize + response.spotGoodsList.length)
    ) {
      throw new FeatureUnavailableError("listSpotGoods.pagination");
    }

    const needsStoreFallback = response.spotGoodsList.some(
      (goods) => !goods.storeName.trim(),
    );
    const storesById = needsStoreFallback
      ? new Map((await listStores(options)).map((store) => [store.id, store]))
      : null;

    if (storeId > 0n && storesById && !storesById.has(storeId.toString())) {
      throw new FeatureUnavailableError("spotGoods.store");
    }

    return {
      goods: response.spotGoodsList.map((goods) => {
        const productStoreId = goods.productTemplate?.storeId.toString();
        const trimmedStoreName = goods.storeName.trim();
        const store =
          trimmedStoreName && productStoreId && productStoreId !== "0"
            ? {
                id: productStoreId,
                name: trimmedStoreName,
                address: "",
                logoUrl: "",
                themeColor: "",
              }
            : productStoreId
              ? storesById?.get(productStoreId)
              : undefined;
        if (!store) throw new FeatureUnavailableError("spotGoods.store");
        return mapSpotGoodsBrief(goods, store);
      }),
      currentPage: response.currentPage,
      totalCount: response.totalCount,
      pageSize,
    };
  }

  throw new FeatureUnavailableError("listSpotGoods");
}

export async function getSpotGoods(
  id: string,
  options: ServiceOptions = {},
): Promise<SpotGoods> {
  const spotGoodsId = parseInt64(id, "现货商品 ID 不正确");
  const dataSource = resolveDataSource(options);

  if (dataSource === "mock" || dataSource === "local") {
    const client = createClient(
      SpotGoodsService,
      createLocalTransport(options),
    );
    const response = await requestLocal("getSpotGoods", () =>
      client.getSpotGoods({ spotGoodsId }),
    );

    if (!response.spotGoodsDetail) {
      throw new FeatureUnavailableError("getSpotGoods");
    }

    return mapSpotGoodsDetail(response.spotGoodsDetail);
  }

  throw new FeatureUnavailableError("getSpotGoods");
}

export async function createSpotGoods(
  input: CreateSpotGoodsInput,
  options: ServiceOptions = {},
): Promise<SpotGoods> {
  const parsedInput = validateCreateSpotGoodsInput(input);
  const dataSource = resolveDataSource(options);

  if (dataSource === "mock" || dataSource === "local") {
    const client = createClient(
      SpotGoodsService,
      createLocalTransport(options),
    );
    const response = await requestLocal("createSpotGoods", () =>
      client.createSpotGoods({
        ...parsedInput,
      }),
    );

    if (!response.spotGoodsDetail) {
      throw new FeatureUnavailableError("createSpotGoods");
    }

    return mapSpotGoodsDetail(response.spotGoodsDetail);
  }

  throw new FeatureUnavailableError("createSpotGoods");
}

function mapSpotGoodsBrief(
  goods: ProtoSpotGoodsBrief,
  store: Store,
): SpotGoodsBrief {
  if (!goods.productTemplate) {
    throw new FeatureUnavailableError("spotGoods.productTemplate");
  }

  const product = mapTemplate(goods.productTemplate);
  if (product.storeId !== store.id) {
    throw new FeatureUnavailableError("spotGoods.store");
  }

  return {
    id: goods.id.toString(),
    product,
    salePriceCents: goods.salePriceCents,
    updatedAt: formatProtoTimestamp(goods.updatedAt),
    stock: goods.stock,
    store,
  };
}

function parseStoreFilter(value: string | undefined): bigint {
  if (value === undefined || value === "0") return 0n;
  return parseInt64(value, "店铺 ID 不正确");
}

function parsePositiveInt32(value: number, message: string): number {
  if (!Number.isInteger(value) || value <= 0 || value > MAX_SIGNED_INT32) {
    throw new ValidationError(message);
  }
  return value;
}

function mapSpotGoodsDetail(goods: ProtoSpotGoodsDetail): SpotGoods {
  if (!goods.productTemplate) {
    throw new FeatureUnavailableError("spotGoods.productTemplate");
  }

  if (!goods.seller) {
    throw new FeatureUnavailableError("spotGoods.seller");
  }

  const updatedAt = formatProtoTimestamp(goods.updatedAt);
  if (!updatedAt) {
    throw new FeatureUnavailableError("spotGoods.updatedAt");
  }

  return {
    id: goods.id.toString(),
    product: mapTemplate(goods.productTemplate),
    salePriceCents: goods.salePriceCents,
    stock: goods.stock,
    sellerId: goods.seller.id.toString(),
    sellerName: goods.seller.name,
    sellerAvatarUrl: goods.seller.avatarUrl,
    ...(goods.storeName ? { storeName: goods.storeName } : {}),
    updatedAt,
  };
}

function mapTemplate(template: ProductTemplate): SpotProductTemplate {
  return {
    id: template.id.toString(),
    title: template.title,
    description: template.description,
    priceCents: template.priceCents,
    storeId: template.storeId.toString(),
    mainImageUrl: template.mainImageUrl,
    barcode: template.barcode,
    updatedAt: formatProtoTimestamp(template.updatedAt),
  };
}

type TimestampInput = string | Timestamp | null;

function validateCreateSpotGoodsInput(input: CreateSpotGoodsInput) {
  const productTemplateId = parseInt64(
    input.productTemplateId,
    "商品模板 ID 不正确",
  );

  if (
    !Number.isInteger(input.salePriceCents) ||
    input.salePriceCents <= 0 ||
    input.salePriceCents > MAX_SIGNED_INT32
  ) {
    throw new ValidationError("现货售价不正确");
  }

  if (
    !Number.isInteger(input.stockTotal) ||
    input.stockTotal <= 0 ||
    input.stockTotal > MAX_SPOT_STOCK
  ) {
    throw new ValidationError("现货库存不正确");
  }

  return {
    productTemplateId,
    salePriceCents: input.salePriceCents,
    stockTotal: input.stockTotal,
    productTemplateUpdatedAt: parseTimestampInput(
      input.productTemplateUpdatedAt,
    ),
  };
}

function parseInt64(value: string, message: string): bigint {
  if (!/^[1-9]\d*$/.test(value)) {
    throw new ValidationError(message);
  }

  const parsed = BigInt(value);

  if (parsed > MAX_SIGNED_INT64) {
    throw new ValidationError(message);
  }

  return parsed;
}

function parseTimestampInput(input: TimestampInput): Timestamp {
  if (!input) {
    throw new ValidationError("商品模板更新时间不能为空");
  }

  if (typeof input === "string") {
    return parseProtoTimestamp(input, "商品模板更新时间不正确");
  }

  return input;
}
