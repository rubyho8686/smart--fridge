import { FoodItem } from '../types';

const DEFAULT_GAS_WEBAPP_URL =
  'https://script.google.com/macros/s/AKfycbw7u2C5lKeCyu5zSFYYoE7etkQeppDOKyGoq24qXPVQDHyhY4iE88ak11iASEYoh7lT/exec';

const GAS_WEBAPP_URL =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_GAS_WEBAPP_URL) ||
  DEFAULT_GAS_WEBAPP_URL;

interface SheetFoodRow {
  id: string;
  zone: number | string;
  name: string;
  tags?: string[] | string | null;
  quantity: number | string;
  price: number | string;
  expiry: string;
  images?: string[] | string | null;
  createdAt?: number | string;
  created_at?: number | string;
}

interface GasResponse<T = unknown> {
  ok: boolean;
  error?: string;
  items?: SheetFoodRow[];
  item?: SheetFoodRow;
  deleted?: boolean;
  imageTruncated?: boolean;
  data?: T;
}

function normalizeStringArray(value: string[] | string | null | undefined): string[] {
  if (Array.isArray(value)) {
    return value.map((v) => String(v).trim()).filter(Boolean);
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.map((v) => String(v).trim()).filter(Boolean);
        }
      } catch {
        // fallback to delimiter split
      }
    }
    return trimmed
      .split(/[,，、]/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function mapRowToFoodItem(row: SheetFoodRow): FoodItem {
  return {
    id: String(row.id),
    zone: Number(row.zone) || 0,
    name: String(row.name || '').trim(),
    tags: normalizeStringArray(row.tags),
    quantity: Number(row.quantity) || 1,
    price: Number(row.price) || 0,
    expiry: String(row.expiry || ''),
    images: normalizeStringArray(row.images),
    createdAt: Number(row.createdAt ?? row.created_at) || Date.now(),
  };
}

function buildUrl(params: Record<string, string>): string {
  const url = new URL(GAS_WEBAPP_URL);
  Object.entries(params).forEach(([key, val]) => {
    url.searchParams.set(key, val);
  });
  return url.toString();
}

async function postToGas(payload: Record<string, unknown>): Promise<GasResponse> {
  // 使用 text/plain;charset=utf-8 避開瀏覽器 CORS OPTIONS 預檢，Google Apps Script doPost 可直接解析
  const res = await fetch(GAS_WEBAPP_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    redirect: 'follow',
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Google Sheets API request failed (${res.status}): ${errText}`);
  }

  const data: GasResponse = await res.json();
  if (!data.ok) {
    throw new Error(data.error || 'Google Sheets API returned ok: false');
  }
  return data;
}

export const sheetsApi = {
  /**
   * 從 Google 試算表讀取全部食材紀錄（由新到舊排序）
   */
  async fetchFoodItems(): Promise<FoodItem[]> {
    const url = buildUrl({ action: 'list', _t: String(Date.now()) });
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Failed to fetch food items (${res.status}): ${errText}`);
    }

    const data: GasResponse = await res.json();
    if (!data.ok) {
      throw new Error(data.error || 'Failed to read from Google Sheets');
    }

    const rows = Array.isArray(data.items) ? data.items : [];
    return rows.map(mapRowToFoodItem);
  },

  /**
   * 新增食材到 Google 試算表
   */
  async insertFoodItem(
    item: Omit<FoodItem, 'id' | 'createdAt'> & { id?: string; createdAt?: number }
  ): Promise<FoodItem> {
    const payload = {
      id:
        item.id ||
        (typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `item-${Date.now()}`),
      zone: item.zone,
      name: item.name,
      tags: item.tags || [],
      quantity: item.quantity,
      price: item.price,
      expiry: item.expiry,
      images: item.images || [],
      createdAt: item.createdAt || Date.now(),
    };

    const data = await postToGas({ action: 'insert', item: payload });
    if (data.imageTruncated) {
      console.warn('Image exceeded Google Sheets 50,000-char cell limit and was trimmed.');
    }

    if (data.item) {
      return mapRowToFoodItem(data.item);
    }
    return mapRowToFoodItem(payload);
  },

  /**
   * 依 ID 從 Google 試算表刪除食材
   */
  async deleteFoodItem(id: string): Promise<void> {
    await postToGas({ action: 'delete', id });
  },

  /**
   * 依 ID 更新 Google 試算表中的食材
   */
  async updateFoodItem(id: string, patch: Partial<FoodItem>): Promise<FoodItem | null> {
    const data = await postToGas({ action: 'update', id, patch });
    return data.item ? mapRowToFoodItem(data.item) : null;
  },
};
