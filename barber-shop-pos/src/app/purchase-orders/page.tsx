"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase/Client";

type UUID = string;

type ProductRow = {
  id: UUID;
  name: string;
  price: number;
  stock: number;
  cost: number;
  active: boolean;
};

type PurchaseOrderRow = {
  id: UUID;
  status: "pending" | "received" | "canceled";
  supplier: string | null;
  note: string | null;
  created_at: string;
  received_at: string | null;
};

type PurchaseOrderItemRow = {
  id: UUID;
  purchase_order_id: UUID;
  product_id: UUID;
  quantity: number;
  unit_cost: number;
  products: ProductRow | null;
};

type DraftItem = {
  product: ProductRow;
  quantity: number;
  unit_cost: number;
};

function money(n: number) {
  const v = Number.isFinite(n) ? n : 0;
  return v.toLocaleString("es-AR", { style: "currency", currency: "ARS" });
}

function normalizeProductJoin(p: any): ProductRow | null {
  if (!p) return null;
  // A veces Supabase/TS lo interpreta como array
  const obj = Array.isArray(p) ? p[0] : p;
  if (!obj) return null;
  return {
    id: obj.id,
    name: obj.name,
    price: Number(obj.price ?? 0),
    stock: Number(obj.stock ?? 0),
    cost: Number(obj.cost ?? 0),
    active: Boolean(obj.active ?? true),
  };
}

export default function PurchaseOrdersPage() {
  const [errMsg, setErrMsg] = useState<string>("");
  const [loading, setLoading] = useState(false);

  // Productos para buscador
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<ProductRow | null>(null);

  // Form de orden
  const [supplier, setSupplier] = useState("");
  const [note, setNote] = useState("");
  const [qty, setQty] = useState<number>(1);
  const [unitCost, setUnitCost] = useState<number>(0);

  // Items armados en memoria (antes de crear la orden)
  const [draftItems, setDraftItems] = useState<DraftItem[]>([]);

  // Listado de órdenes
  const [orders, setOrders] = useState<PurchaseOrderRow[]>([]);
  const [openOrderId, setOpenOrderId] = useState<UUID | null>(null);
  const [itemsByOrder, setItemsByOrder] = useState<Record<UUID, PurchaseOrderItemRow[]>>({});

  const loadProducts = useCallback(async () => {
    setErrMsg("");
    const res = await supabase
      .from("products")
      .select("id,name,price,stock,cost,active")
      .eq("active", true)
      .order("name", { ascending: true });

    if (res.error) {
      setErrMsg(res.error.message);
      setProducts([]);
      return;
    }

    const rows = (res.data ?? []).map((r: any) => ({
      id: r.id,
      name: r.name,
      price: Number(r.price ?? 0),
      stock: Number(r.stock ?? 0),
      cost: Number(r.cost ?? 0),
      active: Boolean(r.active ?? true),
    })) as ProductRow[];

    setProducts(rows);
  }, []);

  const loadOrders = useCallback(async () => {
    setErrMsg("");
    const res = await supabase
      .from("purchase_orders")
      .select("id,status,supplier,note,created_at,received_at")
      .order("created_at", { ascending: false })
      .limit(50);

    if (res.error) {
      setErrMsg(res.error.message);
      setOrders([]);
      return;
    }

    setOrders((res.data ?? []) as PurchaseOrderRow[]);
  }, []);

  const loadOrderItems = useCallback(async (orderId: UUID) => {
    setErrMsg("");
    const res = await supabase
      .from("purchase_order_items")
      .select(
        `
        id,
        purchase_order_id,
        product_id,
        quantity,
        unit_cost,
        products:products ( id, name, price, stock, cost, active )
      `
      )
      .eq("purchase_order_id", orderId)
      .order("id", { ascending: true });

    if (res.error) {
      setErrMsg(`purchase_order_items: ${res.error.message}`);
      return;
    }

    // Normalizamos join products para evitar el error TS y los casos array/objeto
    const normalized = (res.data ?? []).map((r: any) => ({
      id: r.id,
      purchase_order_id: r.purchase_order_id,
      product_id: r.product_id,
      quantity: Number(r.quantity ?? 0),
      unit_cost: Number(r.unit_cost ?? 0),
      products: normalizeProductJoin(r.products),
    })) as PurchaseOrderItemRow[];

    setItemsByOrder((prev) => ({ ...prev, [orderId]: normalized }));
  }, []);

  useEffect(() => {
    loadProducts();
    loadOrders();
  }, [loadProducts, loadOrders]);

  // Sugerencias buscador
  const suggestions = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (s.length < 2) return [];
    return products
      .filter((p) => p.name.toLowerCase().includes(s))
      .slice(0, 10);
  }, [q, products]);

  const draftTotal = useMemo(() => {
    return draftItems.reduce((acc, it) => acc + it.quantity * it.unit_cost, 0);
  }, [draftItems]);

  const addDraftItem = useCallback(() => {
    setErrMsg("");

    if (!selected) {
      setErrMsg("Seleccioná un producto primero.");
      return;
    }
    const qn = Number(qty);
    const cn = Number(unitCost);

    if (!Number.isFinite(qn) || qn <= 0) {
      setErrMsg("La cantidad debe ser mayor a 0.");
      return;
    }
    if (!Number.isFinite(cn) || cn < 0) {
      setErrMsg("El costo unitario debe ser 0 o mayor.");
      return;
    }

    setDraftItems((prev) => {
      // Si ya estaba, acumulamos cantidad y pisamos costo con el último ingresado
      const idx = prev.findIndex((x) => x.product.id === selected.id);
      if (idx === -1) return [...prev, { product: selected, quantity: qn, unit_cost: cn }];

      const copy = [...prev];
      copy[idx] = {
        product: copy[idx].product,
        quantity: copy[idx].quantity + qn,
        unit_cost: cn,
      };
      return copy;
    });

    // Limpieza UX
    setSelected(null);
    setQ("");
    setQty(1);
    setUnitCost(0);
  }, [selected, qty, unitCost]);

  const removeDraftItem = useCallback((productId: UUID) => {
    setDraftItems((prev) => prev.filter((x) => x.product.id !== productId));
  }, []);

  const clearDraft = useCallback(() => {
    setDraftItems([]);
    setSupplier("");
    setNote("");
    setSelected(null);
    setQ("");
    setQty(1);
    setUnitCost(0);
    setErrMsg("");
  }, []);

  const createPendingOrder = useCallback(async () => {
    setErrMsg("");
    if (draftItems.length === 0) {
      setErrMsg("Agregá al menos un item a la orden.");
      return;
    }

    setLoading(true);
    try {
      // 1) crear cabecera
      const head = await supabase
        .from("purchase_orders")
        .insert({
          status: "pending",
          supplier: supplier.trim() ? supplier.trim() : null,
          note: note.trim() ? note.trim() : null,
        })
        .select("id,status,supplier,note,created_at,received_at")
        .single();

      if (head.error) throw head.error;

      const orderId = head.data!.id as UUID;

      // 2) crear items
      const itemsPayload = draftItems.map((it) => ({
        purchase_order_id: orderId,
        product_id: it.product.id,
        quantity: it.quantity, // IMPORTANTE: quantity (no cantidad)
        unit_cost: it.unit_cost,
      }));

      const insItems = await supabase.from("purchase_order_items").insert(itemsPayload);
      if (insItems.error) throw insItems.error;

      // 3) refrescar
      await loadOrders();
      await loadOrderItems(orderId);
      setOpenOrderId(orderId);

      // 4) limpiar draft
      clearDraft();
    } catch (e: any) {
      setErrMsg(e?.message ?? "Error creando orden.");
    } finally {
      setLoading(false);
    }
  }, [draftItems, supplier, note, loadOrders, loadOrderItems, clearDraft]);

  const confirmOrder = useCallback(
    async (order: PurchaseOrderRow) => {
      setErrMsg("");
      setLoading(true);

      try {
        // Aseguramos items cargados
        if (!itemsByOrder[order.id]) {
          await loadOrderItems(order.id);
        }
        const items = itemsByOrder[order.id] ?? [];

        if (items.length === 0) {
          setErrMsg("La orden no tiene items.");
          return;
        }

        // 1) marcar orden como recibida
        const upd = await supabase
          .from("purchase_orders")
          .update({ status: "received", received_at: new Date().toISOString() })
          .eq("id", order.id);

        if (upd.error) throw upd.error;

        // 2) por cada item: sumar stock y pisar costo con unit_cost
        for (const it of items) {
          // Traemos stock actual para sumar
          const pRes = await supabase
            .from("products")
            .select("id,stock")
            .eq("id", it.product_id)
            .single();

          if (pRes.error) throw pRes.error;

          const currentStock = Number(pRes.data?.stock ?? 0);
          const newStock = currentStock + Number(it.quantity ?? 0);

          const upProd = await supabase
            .from("products")
            .update({
              stock: newStock,
              cost: Number(it.unit_cost ?? 0), // pisa costo con el último confirmado
            })
            .eq("id", it.product_id);

          if (upProd.error) throw upProd.error;
        }

        // 3) auditoría en stock_movements (CLAVE: qty)
        const mv = await supabase.from("stock_movements").insert(
          items.map((it) => ({
            product_id: it.product_id,
            type: "purchase",
            qty: Math.abs(Number(it.quantity ?? 0)), // CLAVE: qty
            reason: "Compra",
            sale_id: null,
          }))
        );

        if (mv.error) throw mv.error;

        // 4) refrescar
        await loadOrders();
        await loadProducts();
        await loadOrderItems(order.id);
      } catch (e: any) {
        setErrMsg(e?.message ?? "Error confirmando orden.");
      } finally {
        setLoading(false);
      }
    },
    [itemsByOrder, loadOrderItems, loadOrders, loadProducts]
  );

  const cancelOrder = useCallback(async (orderId: UUID) => {
    setErrMsg("");
    setLoading(true);
    try {
      const upd = await supabase.from("purchase_orders").update({ status: "canceled" }).eq("id", orderId);
      if (upd.error) throw upd.error;
      await loadOrders();
    } catch (e: any) {
      setErrMsg(e?.message ?? "Error cancelando orden.");
    } finally {
      setLoading(false);
    }
  }, [loadOrders]);

  const toggleOpen = useCallback(
    async (orderId: UUID) => {
      if (openOrderId === orderId) {
        setOpenOrderId(null);
        return;
      }
      setOpenOrderId(orderId);
      await loadOrderItems(orderId);
    },
    [openOrderId, loadOrderItems]
  );

  return (
    <main className="mx-auto max-w-5xl p-6">
      {/* Header simple: sin barra duplicada */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Órdenes de compra</h1>
          <p className="text-sm text-gray-600">
            Armá una lista de productos. Al confirmar: suma stock y actualiza el costo del producto con el último costo confirmado.
          </p>
          {errMsg ? <p className="mt-2 text-sm text-red-600">Error: {errMsg}</p> : null}
        </div>

        <button
          className="border rounded px-4 py-2"
          onClick={() => {
            loadProducts();
            loadOrders();
          }}
          disabled={loading}
        >
          Refrescar
        </button>
      </div>

      {/* Nueva orden (draft) */}
      <section className="mt-6 border rounded">
        <div className="border-b px-4 py-3 font-semibold">Nueva orden (pendiente)</div>

        <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium">Proveedor (opcional)</label>
            <input
              className="mt-1 w-full border rounded px-3 py-2"
              placeholder="Ej: Distribuidora X"
              value={supplier}
              onChange={(e) => setSupplier(e.target.value)}
            />
          </div>

          <div>
            <label className="text-sm font-medium">Nota (opcional)</label>
            <input
              className="mt-1 w-full border rounded px-3 py-2"
              placeholder="Ej: entrega el lunes"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          {/* Buscador + sugerencias */}
          <div className="md:col-span-1">
            <label className="text-sm font-medium">Buscar producto</label>
            <input
              className="mt-1 w-full border rounded px-3 py-2"
              placeholder="Escribí para buscar (mínimo 2 letras)"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setSelected(null);
              }}
            />

            {suggestions.length > 0 && (
              <div className="mt-2 border rounded">
                {suggestions.map((p) => (
                  <button
                    key={p.id}
                    className="w-full text-left px-3 py-2 border-b last:border-b-0 hover:bg-gray-50"
                    onClick={() => {
                      setSelected(p);
                      setQ(p.name);
                      setUnitCost(Number(p.cost ?? 0));
                    }}
                  >
                    <div className="font-medium">{p.name}</div>
                    <div className="text-sm text-gray-600">
                      Stock: {p.stock} — Precio: {money(p.price)} — Costo: {money(p.cost)}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Agregar item */}
          <div className="md:col-span-1 border rounded p-4">
            <div className="font-semibold">Agregar item</div>
            <div className="text-sm text-gray-600 mt-1">
              Seleccionado: <span className="font-medium">{selected ? selected.name : "Ninguno"}</span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium">Cantidad</label>
                <input
                  type="number"
                  className="mt-1 w-full border rounded px-3 py-2"
                  value={qty}
                  min={1}
                  onChange={(e) => setQty(Number(e.target.value))}
                />
              </div>

              <div>
                <label className="text-sm font-medium">Costo unitario (compra)</label>
                <input
                  type="number"
                  className="mt-1 w-full border rounded px-3 py-2"
                  value={unitCost}
                  min={0}
                  onChange={(e) => setUnitCost(Number(e.target.value))}
                />
              </div>
            </div>

            <button
              className="mt-3 w-full border rounded px-4 py-2"
              onClick={addDraftItem}
              disabled={loading}
            >
              Agregar a la orden
            </button>
          </div>

          {/* Items draft */}
          <div className="md:col-span-2 border rounded">
            <div className="border-b px-4 py-3 font-semibold">Items de la orden</div>
            <div className="p-4">
              {draftItems.length === 0 ? (
                <div className="text-sm text-gray-600">Todavía no agregaste productos.</div>
              ) : (
                <div className="space-y-2">
                  {draftItems.map((it) => (
                    <div key={it.product.id} className="border rounded p-3 flex items-start justify-between gap-4">
                      <div>
                        <div className="font-medium">{it.product.name}</div>
                        <div className="text-sm text-gray-600">
                          Cantidad: {it.quantity} — Costo unitario: {money(it.unit_cost)} — Subtotal:{" "}
                          {money(it.quantity * it.unit_cost)}
                        </div>
                      </div>
                      <button className="border rounded px-3 py-1" onClick={() => removeDraftItem(it.product.id)}>
                        Quitar
                      </button>
                    </div>
                  ))}

                  <div className="pt-2 flex items-center justify-between">
                    <div className="font-semibold">Total compra</div>
                    <div className="font-semibold">{money(draftTotal)}</div>
                  </div>
                </div>
              )}

              <div className="mt-4 flex gap-2">
                <button className="border rounded px-4 py-2" onClick={clearDraft} disabled={loading}>
                  Limpiar
                </button>
                <button
                  className="border rounded px-4 py-2 bg-black text-white"
                  onClick={createPendingOrder}
                  disabled={loading || draftItems.length === 0}
                >
                  {loading ? "Guardando..." : "Crear orden pendiente"}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Listado */}
      <section className="mt-6 border rounded">
        <div className="border-b px-4 py-3 font-semibold">Listado</div>
        <div className="p-4">
          {orders.length === 0 ? (
            <div className="text-sm text-gray-600">No hay órdenes todavía.</div>
          ) : (
            <div className="space-y-3">
              {orders.map((o) => {
                const isOpen = openOrderId === o.id;
                const items = itemsByOrder[o.id] ?? [];
                const total = items.reduce((acc, it) => acc + Number(it.quantity ?? 0) * Number(it.unit_cost ?? 0), 0);

                return (
                  <div key={o.id} className="border rounded">
                    <div className="p-3 flex items-center justify-between gap-4">
                      <div>
                        <div className="font-semibold">
                          {o.status === "pending" ? "Pendiente" : o.status === "received" ? "Recibida" : "Cancelada"}{" "}
                          <span className="text-sm text-gray-600">
                            ({new Date(o.created_at).toLocaleString("es-AR")})
                          </span>
                        </div>
                        <div className="text-sm text-gray-600">
                          Proveedor: {o.supplier || "-"} — Total compra: {money(total)}
                        </div>
                        {o.note ? <div className="text-sm text-gray-600">Nota: {o.note}</div> : null}
                      </div>

                      <div className="flex gap-2">
                        <button className="border rounded px-3 py-2" onClick={() => toggleOpen(o.id)}>
                          {isOpen ? "Cerrar" : "Ver"}
                        </button>

                        {o.status === "pending" && (
                          <>
                            <button
                              className="border rounded px-3 py-2"
                              onClick={() => confirmOrder(o)}
                              disabled={loading}
                            >
                              Confirmar
                            </button>
                            <button
                              className="border rounded px-3 py-2"
                              onClick={() => cancelOrder(o.id)}
                              disabled={loading}
                            >
                              Cancelar
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {isOpen && (
                      <div className="border-t p-3 space-y-2">
                        {items.length === 0 ? (
                          <div className="text-sm text-gray-600">No hay items cargados.</div>
                        ) : (
                          items.map((it) => (
                            <div key={it.id} className="border rounded p-3">
                              <div className="font-medium">{it.products?.name || "Producto"}</div>
                              <div className="text-sm text-gray-600">
                                Cantidad: {it.quantity} — Costo unitario: {money(it.unit_cost)} — Subtotal:{" "}
                                {money(it.quantity * it.unit_cost)}
                              </div>
                            </div>
                          ))
                        )}
                        <div className="pt-2 flex items-center justify-between">
                          <div className="font-semibold">Total</div>
                          <div className="font-semibold">{money(total)}</div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <div className="mt-6 text-sm text-gray-600">
        <Link href="/sales" className="underline">
          Volver a Caja
        </Link>
      </div>
    </main>
  );
}
