"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  Globe,
  DollarSign,
  Wifi,
  WifiOff,
  Bell,
  Search,
  User,
  CheckCircle2,
  ArrowRightLeft,
  LogOut,
  ChevronDown,
  Menu,
  Sun,
  Moon,
  Laptop,
  Palette,
  Check,
  LayoutGrid,
  SquareMenu,
  Rows3,
  Image as ImageIcon,
  Sliders,
  Sparkles,
} from "lucide-react";
import { usePOSStore } from "@/store/posStore";
import { translations } from "@/lib/i18n";
import { OfflineSyncManager } from "@/lib/offline-sync";
import { COLOR_PALETTES, initThemeListener } from "@/lib/theme";
import { usePOSSettings } from "@/context/POSSettingsContext";

interface HeaderProps {
  currentUser?: any;
  onToggleSidebar?: () => void;
  isSidebarOpen?: boolean;
  isPos?: boolean;
  isDesktopCollapsed?: boolean;
}

export default function Header({
  currentUser: initialUser,
  onToggleSidebar,
  isSidebarOpen = false,
  isPos = false,
  isDesktopCollapsed = false,
}: HeaderProps) {
  const router = useRouter();
  const {
    language,
    setLanguage,
    currency,
    setCurrency,
    exchangeRateKhr,
    currentBranchName,
    setBranch,
    themeMode,
    setThemeMode,
    colorPalette,
    setColorPalette,
  } = usePOSStore();
  const t = translations[language];

  let posSettings: any = null;
  try {
    posSettings = usePOSSettings();
  } catch (e) {}

  const [isOnline, setIsOnline] = useState(true);
  const [offlineCount, setOfflineCount] = useState(0);
  const [showBranchMenu, setShowBranchMenu] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showThemeMenu, setShowThemeMenu] = useState(false);
  const themeMenuRef = useRef<HTMLDivElement>(null);

  const [currentUser, setCurrentUser] = useState<any>(initialUser || {
    fullName: "គណនី",
    role: "STAFF",
    branchName: "សាខាកណ្តាល",
  });
  const [branches, setBranches] = useState<any[]>([]);

  useEffect(() => {
    // 1. Sync current user if passed
    if (initialUser) {
      setCurrentUser(initialUser);
      if (initialUser.branchName && initialUser.branchId) {
        setBranch(initialUser.branchId, initialUser.branchName);
      }
    } else {
      // Fetch current logged-in user
      fetch("/api/auth/me")
        .then((res) => res.json())
        .then((data) => {
          if (data.success && data.user) {
            setCurrentUser(data.user);
            if (data.user.branchName && data.user.branchId) {
              setBranch(data.user.branchId, data.user.branchName);
            }
          }
        })
        .catch(() => {});
    }

    // 2. Fetch live branches directly from database API
    fetch("/api/branches")
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.branches) && data.branches.length > 0) {
          setBranches(data.branches);
          
          // Auto-sync branch name from DB if currentBranchId is found
          const activeBranchId = usePOSStore.getState().currentBranchId;
          const found = data.branches.find((b: any) => b.id === activeBranchId);
          if (found) {
            usePOSStore.getState().setBranch(found.id, found.name);
          } else if (!activeBranchId && data.branches[0]) {
            usePOSStore.getState().setBranch(data.branches[0].id, data.branches[0].name);
          }
        }
      })
      .catch((err) => console.error("Failed to load branches from database:", err));

    // 3. Online/offline listener
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    // Initialize system theme listener
    initThemeListener();

    // Click outside listener for theme menu
    const handleClickOutside = (e: MouseEvent) => {
      if (themeMenuRef.current && !themeMenuRef.current.contains(e.target as Node)) {
        setShowThemeMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);

    const updateOfflineCount = () => {
      setOfflineCount(OfflineSyncManager.getQueue().length);
    };

    updateOfflineCount();
    const interval = setInterval(updateOfflineCount, 5000);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      document.removeEventListener("mousedown", handleClickOutside);
      clearInterval(interval);
    };
  }, [initialUser, setBranch]);

  const handleManualSync = async () => {
    const res = await OfflineSyncManager.syncPendingOrders();
    setOfflineCount(OfflineSyncManager.getQueue().length);
    if (res.syncedCount > 0) {
      alert(`✅ បានធ្វើសមកាលកម្ម ${res.syncedCount} វិក្កយបត្រដោយជោគជ័យ!`);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      window.location.href = "/login";
    } catch {
      window.location.href = "/login";
    }
  };

  const userInitials = (currentUser.fullName || "AD")
    .split(" ")
    .map((w: string) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const isSuperAdminOrAdmin =
    currentUser.role === "SUPER_ADMIN" ||
    currentUser.role === "ADMIN" ||
    !currentUser.branchId;

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-primary-950/20 bg-gradient-to-r from-primary-800 via-primary-700 to-primary-800 dark:from-slate-950 dark:via-primary-950 dark:to-slate-950 px-3 sm:px-6 backdrop-blur shadow-md text-white transition-all duration-300">
      {/* Left: Mobile Hamburger & Branch Selector */}
      <div className="flex items-center gap-2 sm:gap-4 min-w-0">
        {/* Toggle Sidebar Button (Visible on Mobile, or on Desktop when in POS / collapsed mode) */}
        <button
          type="button"
          onClick={onToggleSidebar}
          className={`${
            isPos || isDesktopCollapsed ? "flex" : "lg:hidden flex"
          } h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white hover:bg-white/20 transition shadow-2xs shrink-0 cursor-pointer`}
          title={isPos ? "ម៉ឺនុយ (Menu)" : isDesktopCollapsed ? "បើកម៉ឺនុយ (Show Sidebar)" : "បិទម៉ឺនុយ (Hide Sidebar)"}
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="relative min-w-0">
          {isSuperAdminOrAdmin ? (
            <button
              onClick={() => setShowBranchMenu(!showBranchMenu)}
              className="flex items-center gap-1.5 sm:gap-2 rounded-xl border border-white/25 bg-white/15 px-2.5 sm:px-3 py-1.5 text-xs font-bold text-white hover:bg-white/25 transition shadow-2xs backdrop-blur-xs"
            >
              <Building2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-white shrink-0" />
              <span className="max-w-[110px] sm:max-w-[200px] md:max-w-[240px] truncate">{currentBranchName}</span>
              <ArrowRightLeft className="h-3 w-3 text-white/80 ml-0.5 shrink-0" />
            </button>
          ) : (
            <div className="flex items-center gap-1.5 sm:gap-2 rounded-xl border border-white/25 bg-white/15 px-2.5 sm:px-3 py-1.5 text-xs font-bold text-white shadow-2xs backdrop-blur-xs">
              <Building2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-white shrink-0" />
              <span className="max-w-[110px] sm:max-w-[200px] truncate">{currentBranchName}</span>
              <span className="hidden sm:inline-block text-[10px] font-semibold bg-white/20 text-white px-1.5 py-0.5 rounded">សាខាប្រចាំ</span>
            </div>
          )}

          {isSuperAdminOrAdmin && showBranchMenu && (
            <div className="absolute left-0 mt-2 w-72 sm:w-80 rounded-2xl border border-slate-200 bg-white p-2 shadow-2xl z-50 animate-in fade-in slide-from-top-2">
              <div className="flex items-center justify-between px-3 py-1.5 border-b border-slate-100 mb-1">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  {t.selectBranch} ({branches.length})
                </p>
                <span className="text-[10px] text-teal-700 font-bold bg-teal-50 px-1.5 py-0.5 rounded">
                  ទាញពី Database
                </span>
              </div>
              {branches.length === 0 ? (
                <div className="p-3 text-center text-xs text-slate-400">
                  កំពុងទាញទិន្នន័យសាខា...
                </div>
              ) : (
                <div className="max-h-64 overflow-y-auto space-y-1">
                  {branches.map((b) => {
                    const isSelected =
                      usePOSStore.getState().currentBranchId === b.id ||
                      currentBranchName === b.name;
                    return (
                      <button
                        key={b.id}
                        onClick={() => {
                          setBranch(b.id, b.name);
                          setShowBranchMenu(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-xs text-left transition ${
                          isSelected
                            ? "bg-teal-50 text-teal-900 font-bold border border-teal-200/60 shadow-2xs"
                            : "text-slate-700 hover:bg-slate-50 border border-transparent"
                        }`}
                      >
                        <div className="min-w-0 flex-1 pr-2">
                          <div className="flex items-center gap-1.5 mb-0.5">
                            <span className="font-mono text-[10px] font-bold text-teal-700 bg-teal-100/70 px-1 rounded">
                              {b.code || "BR"}
                            </span>
                            <span className="truncate font-semibold text-slate-800">
                              {b.name}
                            </span>
                            {b.isHeadOffice && (
                              <span className="text-[9px] font-bold bg-amber-100 text-amber-800 px-1 rounded">
                                HQ
                              </span>
                            )}
                          </div>
                          {b.address && (
                            <p className="text-[10px] text-slate-400 truncate">
                              📍 {b.address}
                            </p>
                          )}
                        </div>
                        {isSelected && (
                          <CheckCircle2 className="h-4 w-4 text-teal-600 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Live Exchange Rate Indicator */}
        <div className="hidden xl:flex items-center gap-1.5 text-xs text-white/90 bg-white/15 border border-white/15 px-2.5 py-1 rounded-xl backdrop-blur-xs">
          <span className="text-white/80">អត្រាប្តូរប្រាក់:</span>
          <span className="font-bold text-white font-mono">$1 = {exchangeRateKhr.toLocaleString()} ៛</span>
        </div>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
        {/* Offline / Online Sync Status */}
        {isOnline ? (
          <div className="hidden md:flex items-center gap-1.5 rounded-full bg-emerald-500/25 px-2.5 py-1 text-xs font-bold text-emerald-100 border border-emerald-400/40 backdrop-blur-xs">
            <Wifi className="h-3.5 w-3.5 text-emerald-200" />
            <span>Online</span>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 rounded-full bg-amber-500/25 px-2 py-0.5 sm:px-2.5 sm:py-1 text-[11px] font-bold text-amber-100 border border-amber-400/40 backdrop-blur-xs">
            <WifiOff className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-amber-200" />
            <span className="hidden sm:inline">Offline</span>
          </div>
        )}

        {offlineCount > 0 && (
          <button
            onClick={handleManualSync}
            className="flex items-center gap-1 text-[11px] sm:text-xs bg-amber-500 hover:bg-amber-600 text-white font-bold px-2 py-1 rounded-lg shadow-xs transition"
          >
            <span>Sync ({offlineCount})</span>
          </button>
        )}

        {/* Currency Switcher */}
        <button
          onClick={() => setCurrency(currency === "USD" ? "KHR" : "USD")}
          className="flex items-center gap-1 rounded-xl border border-white/20 bg-white/15 px-2.5 sm:px-3 py-1.5 text-xs font-bold text-white hover:bg-white/25 transition shadow-2xs backdrop-blur-xs"
          title="Switch Display Currency"
        >
          <DollarSign className="h-3.5 w-3.5 text-amber-300" />
          <span>{currency}</span>
        </button>

        {/* POS Card Layout Quick Switcher Button */}
        {posSettings && (
          <button
            type="button"
            onClick={() => posSettings.setIsSelectorOpen(true)}
            className="flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/15 px-2.5 sm:px-3 py-1.5 text-xs font-bold text-white hover:bg-white/25 transition shadow-2xs backdrop-blur-xs"
            title="ប្តូររចនាបទកាតទំនិញ POS (Product Card Style)"
          >
            {posSettings.config.layout === "compact" ? (
              <SquareMenu className="h-3.5 w-3.5 text-amber-300" />
            ) : posSettings.config.layout === "list" ? (
              <Rows3 className="h-3.5 w-3.5 text-cyan-200" />
            ) : posSettings.config.layout === "visual" ? (
              <ImageIcon className="h-3.5 w-3.5 text-rose-300" />
            ) : (
              <LayoutGrid className="h-3.5 w-3.5 text-emerald-300" />
            )}
            <span className="hidden lg:inline capitalize">
              {posSettings.config.layout}
            </span>
          </button>
        )}

        {/* Language Switcher */}
        <button
          onClick={() => {
            const next: Record<"km" | "en" | "zh", "km" | "en" | "zh"> = { km: "en", en: "zh", zh: "km" };
            setLanguage(next[language] || "km");
          }}
          className="flex items-center gap-1 rounded-xl border border-white/20 bg-white/15 px-2.5 sm:px-3 py-1.5 text-xs font-bold text-white hover:bg-white/25 transition shadow-2xs backdrop-blur-xs"
          title="Switch Language (ភាសាខ្មែរ / English / 中文)"
        >
          <Globe className="h-3.5 w-3.5 text-cyan-200" />
          <span className="hidden sm:inline">
            {language === "km" ? "ខ្មែរ" : language === "zh" ? "中文" : "EN"}
          </span>
          <span className="sm:hidden">
            {language === "km" ? "KH" : language === "zh" ? "ZH" : "EN"}
          </span>
        </button>

        {/* Theme & Palette Switcher */}
        <div className="relative" ref={themeMenuRef}>
          <button
            type="button"
            onClick={() => {
              setShowThemeMenu(!showThemeMenu);
              setShowUserMenu(false);
              setShowBranchMenu(false);
            }}
            className="flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/15 px-2.5 sm:px-3 py-1.5 text-xs font-bold text-white hover:bg-white/25 transition shadow-2xs backdrop-blur-xs"
            title="ប្តូរពណ៌ និងរូបរាង (Theme & Colors)"
          >
            {themeMode === "dark" ? (
              <Moon className="h-3.5 w-3.5 text-indigo-200" />
            ) : themeMode === "glass" ? (
              <Sparkles className="h-3.5 w-3.5 text-cyan-200" />
            ) : themeMode === "system" ? (
              <Laptop className="h-3.5 w-3.5 text-white/90" />
            ) : (
              <Sun className="h-3.5 w-3.5 text-amber-300" />
            )}
            <span
              className="h-2.5 w-2.5 rounded-full ring-2 ring-white/60 shrink-0"
              style={{
                backgroundColor:
                  COLOR_PALETTES.find((p) => p.id === colorPalette)?.primaryColor || "#0f766e",
              }}
            />
            <span className="hidden md:inline text-[11px] text-white/90">
              {themeMode === "dark"
                ? "ងងឹត"
                : themeMode === "glass"
                ? "កញ្ចក់"
                : themeMode === "system"
                ? "ស្វ័យប្រវត្តិ"
                : "ពន្លឺ"}
            </span>
          </button>

          {showThemeMenu && (
            <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl z-50 animate-in fade-in slide-in-from-top-2 text-xs">
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
                <span className="font-bold text-slate-800 flex items-center gap-1.5">
                  <Palette className="h-3.5 w-3.5 text-teal-600" />
                  <span>{t.appearance || "ការតុបតែង និងរូបរាង"}</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setShowThemeMenu(false);
                    router.push("/settings");
                  }}
                  className="text-[10px] text-teal-700 font-bold hover:underline"
                >
                  ការកំណត់ &rarr;
                </button>
              </div>

              {/* Mode Toggle */}
              <div className="space-y-1.5 mb-3">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  {t.themeMode || "ទម្រង់ពន្លឺ"}
                </p>
                <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setThemeMode("light")}
                    className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-bold transition ${
                      themeMode === "light"
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    <Sun className="h-3 w-3 text-amber-500" />
                    <span>{t.lightMode || "ពន្លឺ"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setThemeMode("dark")}
                    className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-bold transition ${
                      themeMode === "dark"
                        ? "bg-slate-900 text-white shadow-xs"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    <Moon className="h-3 w-3 text-indigo-400" />
                    <span>{t.darkMode || "ងងឹត"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setThemeMode("glass")}
                    className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-bold transition ${
                      themeMode === "glass"
                        ? "bg-gradient-to-r from-cyan-500/20 to-indigo-500/20 text-slate-900 shadow-xs ring-1 ring-white/80"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    <Sparkles className="h-3 w-3 text-cyan-500" />
                    <span>{t.glassMode || "កញ្ចក់"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setThemeMode("system")}
                    className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-bold transition ${
                      themeMode === "system"
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    <Laptop className="h-3 w-3 text-slate-500" />
                    <span>{t.systemMode || "ស្វ័យប្រវត្តិ"}</span>
                  </button>
                </div>
              </div>

              {/* Palette Grid */}
              <div className="space-y-1.5">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  {t.colorPalette || "កញ្ចប់ពណ៌"}
                </p>
                <div className="grid grid-cols-1 gap-1 max-h-52 overflow-y-auto">
                  {COLOR_PALETTES.map((p) => {
                    const isSelected = colorPalette === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setColorPalette(p.id)}
                        className={`flex items-center justify-between px-2.5 py-1.5 rounded-xl text-left transition border ${
                          isSelected
                            ? "bg-teal-50 border-teal-200/80 font-bold text-slate-900"
                            : "border-transparent hover:bg-slate-50 text-slate-700"
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-3.5 w-3.5 rounded-full ring-2 ring-white shadow-xs shrink-0"
                            style={{ backgroundColor: p.primaryColor }}
                          />
                          <span className="text-[11px] truncate">
                            {language === "en" ? p.nameEn : language === "zh" ? p.nameZh : p.nameKh}
                          </span>
                        </div>
                        {isSelected && <Check className="h-3.5 w-3.5 text-teal-600 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* User Profile Dropdown */}
        <div className="relative pl-1 sm:pl-2 border-l border-white/20">
          <button
            onClick={() => setShowUserMenu(!showUserMenu)}
            className="flex items-center gap-2 rounded-xl p-1 hover:bg-white/10 transition"
          >
            <div className="h-8 w-8 rounded-full bg-white text-primary-900 flex items-center justify-center font-black text-xs shadow-xs">
              {userInitials}
            </div>
            <div className="hidden lg:block text-left">
              <p className="text-xs font-bold text-white leading-tight">{currentUser.fullName}</p>
              <p className="text-[10px] text-white/80 font-semibold">{currentUser.role}</p>
            </div>
            <ChevronDown className="h-3.5 w-3.5 text-white/70 hidden lg:block" />
          </button>

          {showUserMenu && (
            <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-slate-200 bg-white p-2 shadow-2xl z-50 animate-in fade-in slide-in-from-top-2 text-xs">
              <div className="px-3 py-2 border-b border-slate-100 space-y-0.5">
                <p className="font-bold text-slate-900">{currentUser.fullName}</p>
                <p className="text-[10px] text-slate-500 font-mono">@{currentUser.username}</p>
                <p className="text-[10px] text-teal-700 font-mono font-bold bg-teal-50 px-2 py-0.5 rounded-md mt-1 truncate">
                  🏪 {currentUser.storeAddress || "anajak@anajak.com"}
                </p>
              </div>

              <div className="py-1">
                <button
                  onClick={handleLogout}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-50 transition"
                >
                  <LogOut className="h-4 w-4" />
                  <span>ចាកចេញ (Sign Out)</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
