import { FoodItem } from '../types';

const SUPABASE_URL =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_URL) ||
  'https://eepggbczqufssykuqhtj.supabase.co';

const SUPABASE_ANON_KEY =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_ANON_KEY) ||
  'sb_publishable_bhOt5Ze_BiZHNRtaF5fx9w_WnoQUwCy';

interface DBFoodItem {
  id: string;
  zone: number;
  name: string;
  tags?: string[] | null;
  quantity: number;
  price: number | string;
  expiry: string;
  images?: string[] | null;
  created_at: number | string;
}

function getHeaders(extraHeaders: Record<string, string> = {}): HeadersInit {
  return {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    ...extraHeaders,
  };
}

function mapRowToFoodItem(row: DBFoodItem): FoodItem {
  return {
    id: row.id,
    zone: Number(row.zone),
    name: row.name,
    tags: Array.isArray(row.tags) ? row.tags : [],
    quantity: Number(row.quantity) || 1,
    price: Number(row.price) || 0,
    expiry: row.expiry,
    images: Array.isArray(row.images) ? row.images : [],
    createdAt: Number(row.created_at) || Date.now(),
  };
}

export const supabaseApi = {
  /**
   * Fetch all food items from Supabase ordered by created_at descending
   */
  async fetchFoodItems(): Promise<FoodItem[]> {
    const url = `${SUPABASE_URL}/rest/v1/food_items?select=*&order=created_at.desc`;
    const res = await fetch(url, {
      method: 'GET',
      headers: getHeaders(),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Failed to fetch food items (${res.status}): ${errText}`);
    }

    const data: DBFoodItem[] = await res.json();
    return data.map(mapRowToFoodItem);
  },

  /**
   * Insert a new food item into Supabase
   */
  async insertFoodItem(item: Omit<FoodItem, 'id' | 'createdAt'> & { id?: string; createdAt?: number }): Promise<FoodItem> {
    const url = `${SUPABASE_URL}/rest/v1/food_items`;
    const payload = {
      id: item.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `item-${Date.now()}`),
      zone: item.zone,
      name: item.name,
      tags: item.tags || [],
      quantity: item.quantity,
      price: item.price,
      expiry: item.expiry,
      images: item.images || [],
      created_at: item.createdAt || Date.now(),
    };

    const res = await fetch(url, {
      method: 'POST',
      headers: getHeaders({
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      }),
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Failed to insert food item (${res.status}): ${errText}`);
    }

    const data: DBFoodItem[] = await res.json();
    if (data && data.length > 0) {
      return mapRowToFoodItem(data[0]);
    }
    return mapRowToFoodItem(payload);
  },

  /**
   * Delete a food item by ID
   */
  async deleteFoodItem(id: string): Promise<void> {
    const url = `${SUPABASE_URL}/rest/v1/food_items?id=eq.${encodeURIComponent(id)}`;
    const res = await fetch(url, {
      method: 'DELETE',
      headers: getHeaders(),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Failed to delete food item (${res.status}): ${errText}`);
    }
  },

  /**
   * Update an existing food item
   */
  async updateFoodItem(id: string, patch: Partial<FoodItem>): Promise<FoodItem | null> {
    const url = `${SUPABASE_URL}/rest/v1/food_items?id=eq.${encodeURIComponent(id)}`;
    const payload: Partial<DBFoodItem> = {};
    if (patch.name !== undefined) payload.name = patch.name;
    if (patch.zone !== undefined) payload.zone = patch.zone;
    if (patch.tags !== undefined) payload.tags = patch.tags;
    if (patch.quantity !== undefined) payload.quantity = patch.quantity;
    if (patch.price !== undefined) payload.price = patch.price;
    if (patch.expiry !== undefined) payload.expiry = patch.expiry;
    if (patch.images !== undefined) payload.images = patch.images;

    const res = await fetch(url, {
      method: 'PATCH',
      headers: getHeaders({
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      }),
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Failed to update food item (${res.status}): ${errText}`);
    }

    const data: DBFoodItem[] = await res.json();
    return data && data.length > 0 ? mapRowToFoodItem(data[0]) : null;
  },
};
