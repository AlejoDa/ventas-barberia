"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { supabase } from "@/lib/supabase/Client";

type PO = { id: string; status: string; created_at: string; received_at: string | null; supplier: string | null };
type POItem = {
  id: string;
  product_id: string;
  quantity: number;
  unit_cost: number;
  product: { nombre: string };
};

export default function PurchaseOrderDetailPage() {
  const params = useParams();
  const id = params?.id as string;

  const [po, setPo] = useState<PO | null>(null);
  const [items, setItems] = useState<POItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState(false);

  async function load() {
    setLoading(true);

    const poRes = await supabase
      .from("purchase_orders")
      .select("id,status,created_at,received_at,supplier")
      .eq("id", id)
      .single();

    const itemsRes = await supabase
      .from("purchase_order_items")
      .select("id, product_id, quantity, unit_cost, product:products(nombre)")
      .eq("purchase_order_id", id);

    if (poRes.error) console.error("po error", poRes.error);
    if (itemsRes.error) console.error("items error", itemsRes.error);

    setPo((poRes.data as any) ?? null);
    setItems((itemsRes.data as any) ?? []);
    setLoading(false);
  }

  useEffect(() => {
    if (id) load();
  }, [id]);

  const totalCost = useMemo(() => {
    return items.reduce((sum, it) => sum + Number(it.unit_cost) * Number(it.quantity), 0);
  }, [items]);

  async function confirmReceived() {
    if (!po || po.status !== "pending") return;
    if (items.length === 0) return;

    setConfirming(true);

    // 1) marcar orden como received
    const { error: upErr } = await supabase
      .from("purchase_orders")
      .update({ status: "received", received_at: new Date().toISOString() })
      .eq("id", po.id);

    if (upErr) {
      console.error("update po error", upErr);
      setConfirming(false);
      return;
    }

    // 2) por cada item: sumar stock + pisar costo + movimiento
    for (const it of items) {
      // traer stock actual
      const pRes = await supabase.from("products").select("stock").eq("id", it.product_id).single();
      const currentStock = Number((pRes.data as any)?.stock ?? 0);
      const newStock = currentStock + Number(it.quantity);

      await supabase.from("products").update({ stock: newStock, costo: it.unit_cost }).eq("id", it.product_id);

      await supabase.from("stock_movements").insert({
        product_id: it.product_id,
        tipo: "entrada",
        cantidad: Number(it.quantity),
        razon: "Compra",
        sale_id: null,
      });
    }

    await load();
    setConfirming(false);
    alert("Orden confirmada. Stock actualizado y costo pisado.");
  }

  return (
    <div className="mx-auto max-w-5xl p-6">
      <header className="mb-6 flex items-center justify-between border-b pb-4">
        <h1 className="text-xl font-semibold">Órdenes de compra</h1>
        <nav className="flex gap-2">
          <Link className="border px-3 py-1 rounded hover:bg-gray-100" href="/sales">Caja</Link>
          <Link className="border px-3 py-1 rounded hover:bg-gray-100" href="/products">Productos</Link>
          <Link className="border px-3 py-1 rounded hover:bg-gray-100" href="/history">Historial</Link>
          <Link className="border px-3 py-1 rounded hover:bg-gray-100" href="/purchase-orders">Órdenes compra</Link>
        </nav>
      </header>

      {loading ? (
        <div>Cargando…</div>
      ) : !po ? (
        <div>No existe la orden.</div>
      ) : (
        <div className="space-y-4">
          <section className="border rounded p-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-semibold">OC {po.id.slice(0, 8)}</div>
                <div className="text-sm text-gray-600">
                  Creada: {new Date(po.created_at).toLocaleString()} · Estado: {po.status}
                  {po.supplier ? ` · Proveedor: ${po.supplier}` : ""}
                </div>
                {po.received_at && (
                  <div className="text-sm text-gray-600">
                    Recibida: {new Date(po.received_at).toLocaleString()}
                  </div>
                )}
              </div>

              <button
                className="bg-black text-white rounded px-4 py-2 disabled:opacity-60"
                disabled={po.status !== "pending" || confirming}
                onClick={confirmReceived}
              >
                {confirming ? "Confirmando…" : "Confirmar recepción"}
              </button>
            </div>
          </section>

          <section className="border rounded p-4">
            <div className="font-semibold mb-3">Items</div>

            {items.length === 0 ? (
              <div className="text-gray-600">No hay items.</div>
            ) : (
              <div className="space-y-2">
                {items.map((it) => (
                  <div key={it.id} className="border rounded p-3 flex items-center justify-between">
                    <div>
                      <div className="font-semibold">{it.product?.nombre ?? it.product_id}</div>
                      <div className="text-sm text-gray-600">
                        Cantidad: {it.quantity} · Costo unit.: ${Number(it.unit_cost).toFixed(0)}
                      </div>
                    </div>
                    <div className="font-semibold">
                      ${ (Number(it.unit_cost) * Number(it.quantity)).toFixed(0) }
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-4 flex items-center justify-between border-t pt-3">
              <div className="font-semibold">Total compra</div>
              <div className="text-lg font-bold">${totalCost.toFixed(0)}</div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
