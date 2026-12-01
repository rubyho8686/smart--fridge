import React, { useState, useEffect, useCallback } from 'react';
import { FoodItem, Language } from './types';
import { Header } from './components/Header';
import { Navigation, MainTab } from './components/Navigation';
import { FridgeGrid } from './components/FridgeGrid';
import { ZoneDetailModal } from './components/ZoneDetailModal';
import { StatsView } from './components/StatsView';
import { RecipesView } from './components/RecipesView';
import { SyncModal } from './components/SyncModal';
import { SettingsModal } from './components/SettingsModal';
import { SafetyModal } from './components/SafetyModal';
import { syncManager } from './utils/syncManager';

const DEFAULT_INITIAL_ITEMS: FoodItem[] = [
  {
    id: 'item-1',
    zone: 3, // 肉品低溫室
    name: '霜降牛肉片',
    tags: ['牛肉', '加熱'],
    quantity: 2,
    price: 360,
    expiry: getOffsetDateString(2),
    images: ['https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=400&q=80'],
    createdAt: Date.now() - 86400000 * 2,
  },
  {
    id: 'item-2',
    zone: 4, // 海鮮特凍層
    name: '特級草蝦 海鮮',
    tags: ['蝦子', '海鮮'],
    quantity: 1,
    price: 280,
    expiry: getOffsetDateString(4),
    images: ['https://images.unsplash.com/photo-1565680018434-b513d5e5fd47?auto=format&fit=crop&w=400&q=80'],
    createdAt: Date.now() - 86400000,
  },
  {
    id: 'item-3',
    zone: 8, // 特選低溫蛋乳
    name: '牧場鮮乳 早餐',
    tags: ['早餐', '即食'],
    quantity: 1,
    price: 95,
    expiry: getOffsetDateString(-1), // Expired 1 day ago
    images: [],
    createdAt: Date.now() - 86400000 * 7,
  },
  {
    id: 'item-4',
    zone: 12, // 鮮摘綠葉室
    name: '有機高山菠菜',
    tags: ['素食', '小菜'],
    quantity: 3,
    price: 45,
    expiry: getOffsetDateString(6),
    images: [],
    createdAt: Date.now() - 86400000 * 3,
  },
  {
    id: 'item-5',
    zone: 7, // 熟食常備層
    name: '日式豚汁 湯料',
    tags: ['豬肉', '湯料', '加熱'],
    quantity: 1,
    price: 150,
    expiry: getOffsetDateString(1),
    images: [],
    createdAt: Date.now() - 86400000 * 2,
  },
  {
    id: 'item-6',
    zone: 9, // 即食小菜層
    name: '胡麻嫩豆腐',
    tags: ['小菜', '素食', '即食'],
    quantity: 2,
    price: 40,
    expiry: getOffsetDateString(12),
    images: [],
    createdAt: Date.now() - 86400000,
  },
  {
    id: 'item-7',
    zone: 0, // 急速冷凍區
    name: '香嫩雞胸肉',
    tags: ['雞肉', '加熱'],
    quantity: 4,
    price: 240,
    expiry: getOffsetDateString(25),
    images: [],
    createdAt: Date.now(),
  },
];

function getOffsetDateString(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().split('T')[0];
}

export default function App() {
  const [lang, setLang] = useState<Language>(() => {
    return (localStorage.getItem('smart_fridge_lang') as Language) || 'zh';
  });
  const [fontScale, setFontScale] = useState<number>(() => {
    const saved = localStorage.getItem('smart_fridge_font_scale');
    return saved ? parseFloat(saved) : 1.0;
  });

  const [activeTab, setActiveTab] = useState<MainTab>('fridge');
  const [selectedZoneId, setSelectedZoneId] = useState<number | null>(null);
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [safetyModalFoodName, setSafetyModalFoodName] = useState<string | null>(null);
  const [connectedCount, setConnectedCount] = useState(0);

  // Items state
  const [items, setItems] = useState<FoodItem[]>(() => {
    const saved = localStorage.getItem('smart_fridge_items_storage');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      } catch {
        // ignore
      }
    }
    return DEFAULT_INITIAL_ITEMS;
  });

  // Calculate day difference
  const getDaysDiff = useCallback((dateStr: string): number => {
    if (!dateStr) return 999;
    const target = new Date(dateStr);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    target.setHours(0, 0, 0, 0);
    const diffTime = target.getTime() - today.getTime();
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  }, []);

  // Update Font Scale in Root DOM
  useEffect(() => {
    document.documentElement.style.setProperty('--app-font-scale', fontScale.toString());
    localStorage.setItem('smart_fridge_font_scale', fontScale.toString());
  }, [fontScale]);

  // Save Language
  const handleLanguageChange = (newLang: Language) => {
    setLang(newLang);
    localStorage.setItem('smart_fridge_lang', newLang);
  };

  // Sync Manager Initialization & Subscriptions
  useEffect(() => {
    syncManager.initPeer(items);

    const unsubSync = syncManager.subscribeSync((newItems) => {
      setItems(newItems);
    });

    const unsubConn = syncManager.subscribeConnections((uids) => {
      setConnectedCount(uids.length);
    });

    return () => {
      unsubSync();
      unsubConn();
    };
  }, []);

  // Save item
  const handleSaveItem = (newItemData: Omit<FoodItem, 'id' | 'createdAt'>) => {
    const newItem: FoodItem = {
      ...newItemData,
      id: `item-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      createdAt: Date.now(),
    };

    const updated = [newItem, ...items];
    setItems(updated);
    syncManager.broadcastItems(updated);
  };

  // Delete item
  const handleDeleteItem = (id: string) => {
    const updated = items.filter((i) => i.id !== id);
    setItems(updated);
    syncManager.broadcastItems(updated);
  };

  // Count expiring soon for badge
  const expiringBadgeCount = items.filter((i) => getDaysDiff(i.expiry) <= 7).length;

  return (
    <div
      style={{ fontSize: `calc(1rem * var(--app-font-scale, 1))` }}
      className="min-h-screen bg-amber-50/50 text-stone-800 flex flex-col font-sans pb-12 select-none"
    >
      {/* Mobile App Shell Container */}
      <div className="w-full max-w-md mx-auto flex flex-col min-h-screen bg-stone-50/30 sm:shadow-xl sm:border-x border-amber-200/60">
        {/* Pinned Top Header with Family Sync Button */}
        <Header
          lang={lang}
          onOpenSync={() => setIsSyncModalOpen(true)}
          onOpenSettings={() => setIsSettingsModalOpen(true)}
          connectedCount={connectedCount}
        />

        {/* Top Navigation Tabs */}
        <Navigation
          activeTab={activeTab}
          onTabChange={setActiveTab}
          lang={lang}
          expiringBadgeCount={expiringBadgeCount}
        />

        {/* Main Content Area */}
        <main className="flex-1 p-3.5 pt-2">
          {activeTab === 'fridge' && (
            <FridgeGrid
              items={items}
              lang={lang}
              onSelectZone={(zoneId) => setSelectedZoneId(zoneId)}
              getDaysDiff={getDaysDiff}
            />
          )}

          {activeTab === 'recipes' && (
            <RecipesView
              items={items}
              lang={lang}
              getDaysDiff={getDaysDiff}
              onOpenSafetyModal={(name) => setSafetyModalFoodName(name)}
            />
          )}

          {activeTab === 'stats' && (
            <StatsView
              items={items}
              lang={lang}
              onOpenSafetyModal={(name) => setSafetyModalFoodName(name)}
              onDeleteItem={handleDeleteItem}
              onSelectZone={(zoneId) => {
                setSelectedZoneId(zoneId);
              }}
              getDaysDiff={getDaysDiff}
            />
          )}
        </main>

        {/* Zone Detail Modal (18 Storage Zones) with Top Camera Photo Frame & Multi-Select Tags */}
        {selectedZoneId !== null && (
          <ZoneDetailModal
            zoneId={selectedZoneId}
            items={items}
            lang={lang}
            onClose={() => setSelectedZoneId(null)}
            onSaveItem={handleSaveItem}
            onDeleteItem={handleDeleteItem}
            onOpenSafetyModal={(name) => setSafetyModalFoodName(name)}
            getDaysDiff={getDaysDiff}
          />
        )}

        {/* Family Sync (UID) Modal */}
        {isSyncModalOpen && (
          <SyncModal
            lang={lang}
            items={items}
            onClose={() => setIsSyncModalOpen(false)}
            onManualSyncTrigger={() => {
              // broadcast
            }}
          />
        )}

        {/* Settings Modal (Language & Font Scale) */}
        {isSettingsModalOpen && (
          <SettingsModal
            lang={lang}
            fontScale={fontScale}
            onClose={() => setIsSettingsModalOpen(false)}
            onLanguageChange={handleLanguageChange}
            onFontScaleChange={setFontScale}
          />
        )}

        {/* Food Safety Assessment Modal */}
        {safetyModalFoodName !== null && (
          <SafetyModal
            foodName={safetyModalFoodName}
            lang={lang}
            onClose={() => setSafetyModalFoodName(null)}
          />
        )}
      </div>
    </div>
  );
}
