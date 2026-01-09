"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { supabase } from "@/lib/supabase/Client";

type ProductMini = { id: string; name: string };

// OJO: products puede venir como OBJETO o como ARRAY dependiendo de cómo PostgREST infiere la relación.
// Lo tipamos como unión y lo normalizamos al usarlo.
type SaleDetailRow = {
  id: string;
  created_at: string;
  payment_method: string;
  total_list: number;
  total_charged: number;
  sale_items: Array<{
    id: string;
    qty: number;
    price_list: number;
    price_charged: number;
    products: ProductMini | ProductMini[] | null;
  }>;
};

function money(n: number) {
  const v = Number.isFinite(n) ? n : 0;
  return v.toLocaleString("es-AR", { style: "currency", currency: "ARS" });
}

function fmtDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("es-AR");
}

export default function HistoryDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id;

  const [sale, setSale] = useState<SaleDetailRow | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>("");

  async function fetchSale() {
    if (!id) return;

    setLoading(true);
    setErrorMsg("");

    const { data, error } = await supabase
      .from("sales")
      .select(
        `
        id,
        created_at,
        payment_method,
        total_list,
        total_charged,
        sale_items (
          id,
          qty,
          price_list,
          price_charged,
          products ( id, name )
        )
      `
      )
      .eq("id", id)
      .single();

    if (error) {
      console.error("fetchSale error:", error);
      setSale(null);
      setErrorMsg(error.message || "Error cargando la venta.");
      setLoading(false);
      return;
    }

    setSale((data as unknown as SaleDetailRow) || null);
    setLoading(false);
  }

  useEffect(() => {
    fetchSale();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const computed = useMemo(() => {
    if (!sale) return null;

    const items = (sale.sale_items || []).map((it) => {
      const prod = Array.isArray(it.products) ? it.products[0] : it.products;
      const name = prod?.name || "Producto";

      const qty = Number(it.qty || 0);
      const unitList = Number(it.price_list || 0);
      const unitCharged = Number(it.price_charged || 0);

      const lineList = qty * unitList;
      const lineCharged = qty * unitCharged;

      return {
        id: it.id,
        name,
        qty,
        unitList,
        unitCharged,
        lineList,
        lineCharged,
        unitDiff: unitCharged - unitList,
        lineDiff: lineCharged - lineList,
      };
    });

    const totalList = items.reduce((acc, x) => acc + x.lineList, 0);
    const totalCharged = items.reduce((acc, x) => acc + x.lineCharged, 0);
    const diff = totalCharged - totalList;

    return { items, totalList, totalCharged, diff };
  }, [sale]);

  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-sm">
            <Link className="underline" href="/history">
              ← Volver al historial
            </Link>
          </div>

          <h1 className="mt-2 text-2xl font-semibold">Detalle de venta</h1>

          {sale ? (
            <div className="mt-1 text-sm text-gray-700">
              <div>Fecha: {fmtDate(sale.created_at)}</div>
              <div>Método de pago: {sale.payment_method || "-"}</div>
            </div>
          ) : null}

          {errorMsg ? (
            <div className="mt-2 text-sm text-red-600">Error: {errorMsg}</div>
          ) : null}
        </div>

        <button
          className="border px-4 py-2 rounded hover:bg-gray-100"
          onClick={fetchSale}
          disabled={loading}
        >
          {loading ? "Cargando..." : "Refrescar"}
        </button>
      </div>

      <div className="mt-4 border rounded">
        {!sale ? (
          <div className="p-4 text-sm">{loading ? "Cargando..." : "No se encontró la venta."}</div>
        ) : (
          <div className="overflow-auto">
            <table className="w-full text-sm">
              <thead className="border-b">
                <tr className="text-left">
                  <th className="p-3">Producto</th>
                  <th className="p-3 text-right">Cant.</th>
                  <th className="p-3 text-right">Precio lista (u)</th>
                  <th className="p-3 text-right">Precio cobrado (u)</th>
                  <th className="p-3 text-right">Dif. (u)</th>
                  <th className="p-3 text-right">Total lista</th>
                  <th className="p-3 text-right">Total cobrado</th>
                  <th className="p-3 text-right">Dif. total</th>
                </tr>
              </thead>

              <tbody>
                {(computed?.items || []).map((it) => (
                  <tr key={it.id} className="border-b">
                    <td className="p-3">{it.name}</td>
                    <td className="p-3 text-right">{it.qty}</td>
                    <td className="p-3 text-right">{money(it.unitList)}</td>
                    <td className="p-3 text-right">{money(it.unitCharged)}</td>
                    <td className="p-3 text-right">{money(it.unitDiff)}</td>
                    <td className="p-3 text-right">{money(it.lineList)}</td>
                    <td className="p-3 text-right">{money(it.lineCharged)}</td>
                    <td className="p-3 text-right">{money(it.lineDiff)}</td>
                  </tr>
                ))}
              </tbody>

              <tfoot>
                <tr className="border-t font-semibold">
                  <td className="p-3" colSpan={5}>
                    Totales
                  </td>
                  <td className="p-3 text-right">{money(computed?.totalList || 0)}</td>
                  <td className="p-3 text-right">{money(computed?.totalCharged || 0)}</td>
                  <td className="p-3 text-right">{money(computed?.diff || 0)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* Resumen rápido arriba/abajo */}
      {sale && computed ? (
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <div className="border rounded p-3">
            <div className="text-xs text-gray-600">Total lista</div>
            <div className="text-lg font-semibold">{money(computed.totalList)}</div>
          </div>
          <div className="border rounded p-3">
            <div className="text-xs text-gray-600">Total cobrado</div>
            <div className="text-lg font-semibold">{money(computed.totalCharged)}</div>
          </div>
          <div className="border rounded p-3">
            <div className="text-xs text-gray-600">Diferencia</div>
            <div className="text-lg font-semibold">{money(computed.diff)}</div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
