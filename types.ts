export type Language = 'zh' | 'en' | 'ja';

export interface FoodItem {
  id: string;
  zone: number;
  name: string;
  tags?: string[];
  quantity: number;
  price: number;
  expiry: string; // YYYY-MM-DD
  images: string[];
  createdAt: number;
}

export interface ZoneConfig {
  id: number;
  name: {
    zh: string;
    en: string;
    ja: string;
  };
  desc: {
    zh: string;
    en: string;
    ja: string;
  };
  icon: string;
  imageUrl: string;
  temp: string;
}

export interface SyncMessage {
  type: 'SYNC_FULL_STATE' | 'ADD_ITEM' | 'DELETE_ITEM' | 'UPDATE_ITEM';
  payload: {
    items: FoodItem[];
    timestamp: number;
    senderUid: string;
  };
}
