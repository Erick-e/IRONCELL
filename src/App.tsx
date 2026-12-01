import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { fetchCashShifts } from './services/cashRegisterService';
import {
  adjustProductStock,
  createProduct,
  fetchProducts,
  generateNextCode,
  softDeleteProduct,
  updateProduct,
} from './services/inventoryService';
import { computeDashboardSummary, fetchSalesWithDetails } from './services/salesService';
import type { CashShift, Product, ProductInput, SaleWithDetails } from './types/database';
import { CashRegisterView } from './components/CashRegisterView';
import { DashboardView } from './components/DashboardView';
import { InventoryView } from './components/InventoryView';
import { KardexModal } from './components/KardexModal';
import { Layout, type WebTab } from './components/Layout';
import { LoginScreen } from './components/LoginScreen';
import { PosView } from './components/PosView';
import { ProductModal } from './components/ProductModal';
import { SalesHistoryView } from './components/SalesHistoryView';

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authChecking, setAuthChecking] = useState(true);

  const [activeTab, setActiveTab] = useState<WebTab>('dashboard');
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<SaleWithDetails[]>([]);
  const [shifts, setShifts] = useState<CashShift[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [busyProductId, setBusyProductId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [kardexOpen, setKardexOpen] = useState(false);
  const [kardexProduct, setKardexProduct] = useState<Product | null>(null);

  const refreshTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!supabase || !isSupabaseConfigured) {
      setAuthChecking(false);
      return;
    }

    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (mounted) {
        setSession(data.session ?? null);
        setAuthChecking(false);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (!nextSession) {
        setProducts([]);
        setSales([]);
        setShifts([]);
        setRealtimeConnected(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const loadAllData = useCallback(async () => {
    if (!session) return;
    setLoadingData(true);
    setDataError(null);
    try {
      const [prods, salesList, shiftsList] = await Promise.all([
        fetchProducts(),
        fetchSalesWithDetails(),
        fetchCashShifts(),
      ]);
      setProducts(prods);
      setSales(salesList);
      setShifts(shiftsList);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Error al sincronizar con Supabase.');
    } finally {
      setLoadingData(false);
    }
  }, [session]);

  useEffect(() => {
    if (session) {
      void loadAllData();
    }
  }, [session, loadAllData]);

  // Suscripción Supabase Realtime (actualización automática en vivo sin botón manual)
  useEffect(() => {
    if (!session || !supabase) return;

    const scheduleRefresh = () => {
      if (refreshTimerRef.current !== null) {
        window.clearTimeout(refreshTimerRef.current);
      }
      refreshTimerRef.current = window.setTimeout(() => {
        void loadAllData();
      }, 350);
    };

    const channel = supabase
      .channel('ironcell-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'productos' }, scheduleRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ventas' }, scheduleRefresh)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'detalle_ventas' },
        scheduleRefresh,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'movimientos' },
        scheduleRefresh,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'cortes_caja' },
        scheduleRefresh,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'movimientos_caja' },
        scheduleRefresh,
      )
      .subscribe((status) => {
        setRealtimeConnected(status === 'SUBSCRIBED');
      });

    return () => {
      if (refreshTimerRef.current !== null) {
        window.clearTimeout(refreshTimerRef.current);
      }
      void supabase?.removeChannel(channel);
    };
  }, [session, loadAllData]);

  const dashboardSummary = useMemo(
    () => computeDashboardSummary(sales, products),
    [sales, products],
  );

  const suggestedCode = useMemo(() => generateNextCode(products), [products]);
  const userEmail = session?.user?.email ?? '';

  async function handleLogout() {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setSession(null);
  }

  async function handleSaveProduct(input: ProductInput, existing: Product | null) {
    if (existing) {
      await updateProduct(existing.uuid, existing, input, userEmail);
    } else {
      await createProduct(input, userEmail);
    }
    await loadAllData();
  }

  async function handleAdjustStock(product: Product, delta: number) {
    setBusyProductId(product.uuid);
    setDataError(null);
    try {
      const updated = await adjustProductStock(product, delta, userEmail);
      setProducts((prev) => prev.map((item) => (item.uuid === updated.uuid ? updated : item)));
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'No se pudo ajustar el stock.');
    } finally {
      setBusyProductId(null);
    }
  }

  async function handleDeleteProduct(product: Product) {
    const confirmed = window.confirm(
      `¿Eliminar "${product.nombre}" (${product.codigo}) del inventario?`,
    );
    if (!confirmed) return;

    setBusyProductId(product.uuid);
    setDataError(null);
    try {
      await softDeleteProduct(product.uuid);
      setProducts((prev) => prev.filter((item) => item.uuid !== product.uuid));
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'No se pudo eliminar el producto.');
    } finally {
      setBusyProductId(null);
    }
  }

  if (authChecking) {
    return (
      <div className="min-h-dvh bg-white flex flex-col items-center justify-center gap-3 text-sm text-[#6B7280]">
        <div className="w-8 h-8 rounded-full border-2 border-[#E5E7EB] border-t-[#2563EB] animate-spin" />
        <span>Verificando sesión...</span>
      </div>
    );
  }

  if (!session) {
    return <LoginScreen />;
  }

  return (
    <Layout
      activeTab={activeTab}
      onChangeTab={setActiveTab}
      userEmail={userEmail}
      realtimeConnected={realtimeConnected}
      syncing={loadingData}
      onLogout={() => void handleLogout()}
    >
      {dataError && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {dataError}
        </div>
      )}

      {activeTab === 'dashboard' && (
        <DashboardView
          summary={dashboardSummary}
          busyProductId={busyProductId}
          onQuickRestock={(prod, delta) => void handleAdjustStock(prod, delta)}
          onGoInventory={() => setActiveTab('inventory')}
          onGoSales={() => setActiveTab('sales')}
        />
      )}

      {activeTab === 'pos' && (
        <PosView
          products={products}
          sales={sales}
          userEmail={userEmail}
          onSaleCompleted={loadAllData}
        />
      )}

      {activeTab === 'inventory' && (
        <InventoryView
          products={products}
          busyProductId={busyProductId}
          onAddProduct={() => {
            setEditingProduct(null);
            setModalOpen(true);
          }}
          onEditProduct={(prod) => {
            setEditingProduct(prod);
            setModalOpen(true);
          }}
          onDeleteProduct={(prod) => void handleDeleteProduct(prod)}
          onAdjustStock={(prod, delta) => void handleAdjustStock(prod, delta)}
          onOpenKardex={(prod) => {
            setKardexProduct(prod);
            setKardexOpen(true);
          }}
        />
      )}

      {activeTab === 'cash' && (
        <CashRegisterView
          shifts={shifts}
          sales={sales}
          userEmail={userEmail}
          onChanged={loadAllData}
        />
      )}

      {activeTab === 'sales' && (
        <SalesHistoryView
          sales={sales}
          products={products}
          userEmail={userEmail}
          onDataRestored={loadAllData}
          onOpenKardex={() => {
            setKardexProduct(null);
            setKardexOpen(true);
          }}
        />
      )}

      <ProductModal
        open={modalOpen}
        product={editingProduct}
        suggestedCode={suggestedCode}
        onClose={() => setModalOpen(false)}
        onSave={handleSaveProduct}
      />

      <KardexModal
        open={kardexOpen}
        product={kardexProduct}
        onClose={() => setKardexOpen(false)}
      />
    </Layout>
  );
}

export default App;
