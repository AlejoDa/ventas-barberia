"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase/Client";

type SaleRow = {
  id: string;
  created_at: string;
  payment_method: string;
  total_list: number;
  total_charged: number;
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

export default function HistoryPage() {
  const [rows, setRows] = useState<SaleRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>("");

  const fetchSales = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");

    const { data, error } = await supabase
      .from("sales")
      .select("id, created_at, payment_method, total_list, total_charged")
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) {
      console.error("fetchSales error:", error);
      setRows([]);
      setErrorMsg(error.message || "Error cargando ventas.");
      setLoading(false);
      return;
    }

    setRows((data as SaleRow[]) || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchSales();
  }, [fetchSales]);

  const computed = useMemo(() => {
    const totalCharged = rows.reduce((acc, r) => acc + (r.total_charged || 0), 0);
    const totalList = rows.reduce((acc, r) => acc + (r.total_list || 0), 0);
    return { totalCharged, totalList, diff: totalCharged - totalList };
  }, [rows]);

  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Historial de ventas</h1>
          <div className="text-sm text-gray-600">
            Últimas 50 ventas registradas (con método de pago). Entrá a una venta para ver el
            detalle y la diferencia entre precio lista y cobrado.
          </div>
          {errorMsg ? (
            <div className="mt-2 text-sm text-red-600">Error: {errorMsg}</div>
          ) : null}
        </div>

        <button
          className="border px-4 py-2 rounded hover:bg-gray-100"
          onClick={fetchSales}
          disabled={loading}
        >
          {loading ? "Cargando..." : "Refrescar"}
        </button>
      </div>

      <div className="mt-4 border rounded">
        {rows.length === 0 ? (
          <div className="p-4 text-sm">{loading ? "Cargando..." : "No hay ventas todavía."}</div>
        ) : (
          <div className="overflow-auto">
            <table className="w-full text-sm">
              <thead className="border-b">
                <tr className="text-left">
                  <th className="p-3">Fecha</th>
                  <th className="p-3">Método</th>
                  <th className="p-3 text-right">Total lista</th>
                  <th className="p-3 text-right">Total cobrado</th>
                  <th className="p-3 text-right">Diferencia</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const diff = (r.total_charged || 0) - (r.total_list || 0);
                  return (
                    <tr key={r.id} className="border-b hover:bg-gray-50">
                      <td className="p-3">
                        <Link className="underline" href={`/history/${r.id}`}>
                          {fmtDate(r.created_at)}
                        </Link>
                      </td>
                      <td className="p-3">{r.payment_method || "-"}</td>
                      <td className="p-3 text-right">{money(r.total_list || 0)}</td>
                      <td className="p-3 text-right">{money(r.total_charged || 0)}</td>
                      <td className="p-3 text-right">{money(diff)}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t font-semibold">
                  <td className="p-3" colSpan={2}>
                    Totales (últimas {rows.length})
                  </td>
                  <td className="p-3 text-right">{money(computed.totalList)}</td>
                  <td className="p-3 text-right">{money(computed.totalCharged)}</td>
                  <td className="p-3 text-right">{money(computed.diff)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
