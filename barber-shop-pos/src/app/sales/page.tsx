"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase/Client";

type ProductRow = {
  id: string;
  name: string;
  price: number;
  cost: number;
  stock: number;
  active: boolean;
};

type CartItem = {
  product: ProductRow;
  qty: number;
  priceCharged: number; // precio que se va a cobrar por unidad
};

function money(n: number) {
  return new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(n || 0);
}

export default function SalesPage() {
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [filter, setFilter] = useState("");
  const [loading, setLoading] = useState(false);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [payMethod, setPayMethod] = useState<"cash" | "transfer">("cash");

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return products
      .filter((p) => p.active)
      .filter((p) => (q ? p.name.toLowerCase().includes(q) : true))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [products, filter]);

  const totals = useMemo(() => {
    const totalList = cart.reduce((acc, it) => acc + it.qty * (it.product.price || 0), 0);
    const totalCharged = cart.reduce((acc, it) => acc + it.qty * (Number(it.priceCharged) || 0), 0);
    return { totalList, totalCharged, diff: totalCharged - totalList };
  }, [cart]);

  async function fetchProducts() {
    setLoading(true);
    const { data, error } = await supabase
      .from("products")
      .select("id,name,price,cost,stock,active")
      .order("name", { ascending: true });

    if (error) {
      console.error("fetchProducts error:", error);
      setProducts([]);
    } else {
      setProducts((data || []) as ProductRow[]);
    }
    setLoading(false);
  }

  useEffect(() => {
    fetchProducts();
  }, []);

  function addToCart(p: ProductRow) {
    setCart((prev) => {
      const idx = prev.findIndex((x) => x.product.id === p.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], qty: copy[idx].qty + 1 };
        return copy;
      }
      return [...prev, { product: p, qty: 1, priceCharged: p.price || 0 }];
    });
  }

  function changeQty(productId: string, delta: number) {
    setCart((prev) => {
      const copy = prev.map((it) => ({ ...it }));
      const idx = copy.findIndex((x) => x.product.id === productId);
      if (idx < 0) return prev;
      const nextQty = copy[idx].qty + delta;
      if (nextQty <= 0) return copy.filter((x) => x.product.id !== productId);
      copy[idx].qty = nextQty;
      return copy;
    });
  }

  function setCharged(productId: string, value: string) {
    const n = Number(value);
    setCart((prev) =>
      prev.map((it) => (it.product.id === productId ? { ...it, priceCharged: Number.isFinite(n) ? n : 0 } : it))
    );
  }

  function clearCart() {
    setCart([]);
  }

  async function confirmSale() {
    if (cart.length === 0) return;

    setLoading(true);

    // 1) crear cabecera
    const totalList = totals.totalList;
    const totalCharged = totals.totalCharged;

    const { data: saleInserted, error: saleErr } = await supabase
      .from("sales")
      .insert({
        total_list: totalList,
        total_charged: totalCharged,
        payment_method: payMethod,
      })
      .select("id")
      .single();

    if (saleErr || !saleInserted?.id) {
      console.error("confirmSale sale insert error:", saleErr);
      alert("Error creando la venta.");
      setLoading(false);
      return;
    }

    const saleId = saleInserted.id as string;

    // 2) insertar items (guardamos precio lista y cobrado)
    const itemsPayload = cart.map((it) => ({
      sale_id: saleId,
      product_id: it.product.id,
      qty: it.qty,
      price_list: it.product.price || 0,
      price_charged: Number(it.priceCharged) || 0,
    }));

    const { error: itemsErr } = await supabase.from("sale_items").insert(itemsPayload);

    if (itemsErr) {
      console.error("confirmSale items insert error:", itemsErr);
      alert("Error guardando items de la venta.");
      setLoading(false);
      return;
    }

    // 3) descontar stock producto por producto (simple)
    // Nota: para producción conviene hacerlo con RPC/transaction, pero para MVP funciona bien.
    for (const it of cart) {
      const newStock = Math.max(0, (it.product.stock || 0) - it.qty);
      const { error: stockErr } = await supabase.from("products").update({ stock: newStock }).eq("id", it.product.id);
      if (stockErr) {
        console.error("stock update error:", stockErr);
      }
    }

    // 4) refresh + limpiar carrito
    await fetchProducts();
    clearCart();
    setLoading(false);
    alert("Venta confirmada.");
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <div className="mb-4">
        <h1 className="text-xl font-semibold">Caja (POS)</h1>
        <p className="text-sm text-gray-600">Buscá productos, agregalos al carrito y confirmá la venta.</p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Buscar */}
        <div className="border rounded p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="font-semibold">Buscar producto</div>
            <button
              onClick={fetchProducts}
              className="border px-3 py-1 rounded hover:bg-gray-100"
              disabled={loading}
            >
              Refrescar
            </button>
          </div>

          <input
            className="w-full border rounded px-3 py-2"
            placeholder="Escribí para filtrar (ej: crema)"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />

          <div className="mt-3 space-y-2">
            {filtered.length === 0 ? (
              <div className="text-sm text-gray-600">No hay productos.</div>
            ) : (
              filtered.map((p) => (
                <div key={p.id} className="border rounded p-3 flex items-center justify-between">
                  <div>
                    <div className="font-semibold">{p.name}</div>
                    <div className="text-sm text-gray-700">
                      Stock: {p.stock} · Precio: {money(p.price)}
                    </div>
                  </div>
                  <button
                    className="bg-black text-white px-3 py-1 rounded"
                    onClick={() => addToCart(p)}
                    disabled={loading}
                  >
                    Agregar
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Carrito */}
        <div className="border rounded p-4">
          <div className="font-semibold mb-2">Carrito</div>

          {cart.length === 0 ? (
            <div className="text-sm text-gray-600">Todavía no agregaste productos.</div>
          ) : (
            <div className="space-y-3">
              {cart.map((it) => {
                const unitList = it.product.price || 0;
                const unitCharged = Number(it.priceCharged) || 0;
                const lineList = it.qty * unitList;
                const lineCharged = it.qty * unitCharged;

                return (
                  <div key={it.product.id} className="border rounded p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="font-semibold">{it.product.name}</div>
                        <div className="text-sm text-gray-700">
                          Precio lista: {money(unitList)} · Stock: {it.product.stock}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button className="border rounded px-2" onClick={() => changeQty(it.product.id, -1)}>
                          -
                        </button>
                        <div className="w-8 text-center">{it.qty}</div>
                        <button className="border rounded px-2" onClick={() => changeQty(it.product.id, +1)}>
                          +
                        </button>
                      </div>
                    </div>

                    <div className="mt-3">
                      <div className="text-sm font-semibold mb-1">Precio cobrado (c/u)</div>
                      <input
                        className="w-full border rounded px-3 py-2"
                        value={String(it.priceCharged)}
                        onChange={(e) => setCharged(it.product.id, e.target.value)}
                        inputMode="numeric"
                      />
                    </div>

                    <div className="mt-3 border-t pt-3 text-sm">
                      <div className="flex justify-between">
                        <span>Subtotal (lista)</span>
                        <span className="font-semibold">{money(lineList)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Subtotal (cobrado)</span>
                        <span className="font-semibold">{money(lineCharged)}</span>
                      </div>
                      <div className="flex justify-between text-gray-700">
                        <span>Diferencia</span>
                        <span className="font-semibold">{money(lineCharged - lineList)}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-4 border-t pt-3 flex items-center justify-between">
            <div className="font-semibold">Total (cobrado)</div>
            <div className="font-semibold">{money(totals.totalCharged)}</div>
          </div>
          <div className="text-sm text-gray-700 flex items-center justify-between">
            <div>Total (lista)</div>
            <div className="font-semibold">{money(totals.totalList)}</div>
          </div>
          <div className="text-sm text-gray-700 flex items-center justify-between">
            <div>Diferencia total</div>
            <div className="font-semibold">{money(totals.diff)}</div>
          </div>

          <div className="mt-3 border rounded p-3">
            <div className="font-semibold mb-2">Método de pago</div>
            <div className="flex gap-2">
              <button
                className={`border rounded px-4 py-2 ${payMethod === "cash" ? "bg-black text-white" : "hover:bg-gray-100"}`}
                onClick={() => setPayMethod("cash")}
              >
                Efectivo
              </button>
              <button
                className={`border rounded px-4 py-2 ${payMethod === "transfer" ? "bg-black text-white" : "hover:bg-gray-100"}`}
                onClick={() => setPayMethod("transfer")}
              >
                Transferencia
              </button>
            </div>
          </div>

          <button
            className="mt-3 w-full border rounded px-3 py-2 hover:bg-gray-100"
            onClick={clearCart}
            disabled={loading || cart.length === 0}
          >
            Vaciar carrito
          </button>

          <button
            className="mt-2 w-full bg-black text-white rounded px-3 py-2 disabled:opacity-50"
            onClick={confirmSale}
            disabled={loading || cart.length === 0}
          >
            Confirmar venta
          </button>

          <div className="mt-4 text-sm text-gray-600">
            Ver ventas en{" "}
            <Link className="underline" href="/history">
              Historial
            </Link>
            .
          </div>
        </div>
      </div>
    </div>
  );
}
