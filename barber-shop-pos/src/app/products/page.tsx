// src/app/products/page.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase/Client";

type Product = {
  id: string;
  name: string;
  price: number;
  stock: number;
  cost: number | null;
  active: boolean;
  created_at?: string;
};

function toNumber(v: string) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function moneyARS(n: number) {
  // Simple (sin Intl para evitar problemas). Ajustá si querés.
  return `$${Math.round(n).toString()}`;
}

export default function ProductsPage() {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState("");

  // Crear
  const [newName, setNewName] = useState("");
  const [newPrice, setNewPrice] = useState("0");
  const [newStock, setNewStock] = useState("0");
  const [newCost, setNewCost] = useState("0");

  // Editar
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editPrice, setEditPrice] = useState("0");
  const [editStock, setEditStock] = useState("0");
  const [editCost, setEditCost] = useState("0");
  const [editActive, setEditActive] = useState(true);

  // Mostrar inactivos
  const [showInactive, setShowInactive] = useState(false);

  async function fetchProducts() {
    setLoading(true);
    try {
      // IMPORTANTE: columnas en DB (según tu SQL): name, price, stock, cost, active
      const { data, error } = await supabase
        .from("products")
        .select("id, name, price, stock, cost, active, created_at")
        .order("created_at", { ascending: false });

      if (error) throw error;
      setProducts((data ?? []) as Product[]);
    } catch (e: any) {
      console.error("fetchProducts error:", e);
      alert(
        `Error al traer productos.\n\n${e?.message ?? "Revisá consola"}`
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchProducts();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const okActive = showInactive ? true : p.active;
      const okSearch = q ? p.name?.toLowerCase().includes(q) : true;
      return okActive && okSearch;
    });
  }, [products, search, showInactive]);

  async function createProduct() {
    const name = newName.trim();
    if (!name) return alert("Falta el nombre.");

    const price = toNumber(newPrice);
    const stock = Math.max(0, Math.floor(toNumber(newStock)));
    const cost = toNumber(newCost);

    setSaving(true);
    try {
      const { error } = await supabase.from("products").insert([
        {
          name,
          price,
          stock,
          cost,
          active: true,
        },
      ]);
      if (error) throw error;

      setNewName("");
      setNewPrice("0");
      setNewStock("0");
      setNewCost("0");
      await fetchProducts();
    } catch (e: any) {
      console.error("createProduct error:", e);
      alert(`Error al crear.\n\n${e?.message ?? "Revisá consola"}`);
    } finally {
      setSaving(false);
    }
  }

  function startEdit(p: Product) {
    setEditingId(p.id);
    setEditName(p.name ?? "");
    setEditPrice(String(p.price ?? 0));
    setEditStock(String(p.stock ?? 0));
    setEditCost(String(p.cost ?? 0));
    setEditActive(!!p.active);
  }

  function cancelEdit() {
    setEditingId(null);
  }

  async function saveEdit() {
    if (!editingId) return;

    const name = editName.trim();
    if (!name) return alert("Falta el nombre.");

    const price = toNumber(editPrice);
    const stock = Math.max(0, Math.floor(toNumber(editStock)));
    const cost = toNumber(editCost);

    setSaving(true);
    try {
      const { error } = await supabase
        .from("products")
        .update({
          name,
          price,
          stock,
          cost,
          active: editActive,
        })
        .eq("id", editingId);

      if (error) throw error;

      setEditingId(null);
      await fetchProducts();
    } catch (e: any) {
      console.error("saveEdit error:", e);
      alert(`Error al guardar.\n\n${e?.message ?? "Revisá consola"}`);
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(p: Product) {
    const next = !p.active;
    const label = next ? "activar" : "desactivar";
    if (!confirm(`¿Querés ${label} "${p.name}"?`)) return;

    setSaving(true);
    try {
      const { error } = await supabase
        .from("products")
        .update({ active: next })
        .eq("id", p.id);

      if (error) throw error;
      await fetchProducts();
    } catch (e: any) {
      console.error("toggleActive error:", e);
      alert(`Error al cambiar estado.\n\n${e?.message ?? "Revisá consola"}`);
    } finally {
      setSaving(false);
    }
  }

  async function hardDelete(p: Product) {
    if (
      !confirm(
        `Esto elimina el producto definitivamente.\n\n¿Eliminar "${p.name}"?`
      )
    )
      return;

    setSaving(true);
    try {
      const { error } = await supabase.from("products").delete().eq("id", p.id);
      if (error) throw error;
      await fetchProducts();
    } catch (e: any) {
      console.error("delete error:", e);
      alert(`Error al eliminar.\n\n${e?.message ?? "Revisá consola"}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Productos</h1>
          <p className="text-sm text-gray-600">
            Creá, editá y desactivá productos (inactivos no aparecen en Caja).
          </p>
        </div>

        <button
          onClick={fetchProducts}
          className="border px-4 py-2 rounded"
          disabled={loading}
        >
          {loading ? "Cargando..." : "Refrescar"}
        </button>
      </div>

      {/* Nuevo producto */}
      <section className="border rounded p-4 mb-6">
        <h2 className="font-semibold mb-3">Nuevo producto</h2>

        <div className="grid gap-3">
          <div>
            <label className="text-sm">Nombre</label>
            <input
              className="border rounded w-full px-3 py-2"
              placeholder="Ej: Cera mate 100ml"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="text-sm">Precio (venta)</label>
              <input
                className="border rounded w-full px-3 py-2"
                value={newPrice}
                onChange={(e) => setNewPrice(e.target.value)}
                inputMode="numeric"
              />
            </div>
            <div>
              <label className="text-sm">Stock</label>
              <input
                className="border rounded w-full px-3 py-2"
                value={newStock}
                onChange={(e) => setNewStock(e.target.value)}
                inputMode="numeric"
              />
            </div>
            <div>
              <label className="text-sm">Costo (último)</label>
              <input
                className="border rounded w-full px-3 py-2"
                value={newCost}
                onChange={(e) => setNewCost(e.target.value)}
                inputMode="numeric"
              />
            </div>
          </div>

          <button
            onClick={createProduct}
            disabled={saving}
            className="mt-2 w-full bg-black text-white rounded px-4 py-2 disabled:opacity-60"
          >
            {saving ? "Guardando..." : "Guardar producto"}
          </button>
        </div>
      </section>

      {/* Edición */}
      <section className="border rounded p-4 mb-6">
        <h2 className="font-semibold mb-3">Edición</h2>

        {!editingId ? (
          <p className="text-sm text-gray-600">
            Elegí un producto del listado y tocá “Editar”.
          </p>
        ) : (
          <div className="grid gap-3">
            <div>
              <label className="text-sm">Nombre</label>
              <input
                className="border rounded w-full px-3 py-2"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="text-sm">Precio (venta)</label>
                <input
                  className="border rounded w-full px-3 py-2"
                  value={editPrice}
                  onChange={(e) => setEditPrice(e.target.value)}
                  inputMode="numeric"
                />
              </div>
              <div>
                <label className="text-sm">Stock</label>
                <input
                  className="border rounded w-full px-3 py-2"
                  value={editStock}
                  onChange={(e) => setEditStock(e.target.value)}
                  inputMode="numeric"
                />
              </div>
              <div>
                <label className="text-sm">Costo (último)</label>
                <input
                  className="border rounded w-full px-3 py-2"
                  value={editCost}
                  onChange={(e) => setEditCost(e.target.value)}
                  inputMode="numeric"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={editActive}
                onChange={(e) => setEditActive(e.target.checked)}
              />
              Activo (si está desactivado, no aparece en Caja)
            </label>

            <div className="flex gap-2">
              <button
                onClick={saveEdit}
                disabled={saving}
                className="flex-1 bg-black text-white rounded px-4 py-2 disabled:opacity-60"
              >
                {saving ? "Guardando..." : "Guardar cambios"}
              </button>
              <button
                onClick={cancelEdit}
                disabled={saving}
                className="flex-1 border rounded px-4 py-2"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Listado */}
      <section className="border rounded p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold">Listado</h2>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(e) => setShowInactive(e.target.checked)}
            />
            Ver inactivos
          </label>
        </div>

        <input
          className="border rounded w-full px-3 py-2 mb-4"
          placeholder="Buscar por nombre..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        {filtered.length === 0 ? (
          <p className="text-sm text-gray-600">No hay productos.</p>
        ) : (
          <div className="divide-y">
            {filtered.map((p) => (
              <div key={p.id} className="py-3 flex items-center justify-between">
                <div>
                  <div className="font-semibold flex items-center gap-2">
                    <span>{p.name}</span>
                    {!p.active && (
                      <span className="text-xs border px-2 py-0.5 rounded">
                        INACTIVO
                      </span>
                    )}
                  </div>
                  <div className="text-sm text-gray-700">
                    Stock: {p.stock} · Precio: {moneyARS(p.price)} · Costo:{" "}
                    {p.cost == null ? "-" : moneyARS(p.cost)}
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    className="border rounded px-3 py-2"
                    onClick={() => startEdit(p)}
                  >
                    Editar
                  </button>
                  <button
                    className="border rounded px-3 py-2"
                    onClick={() => toggleActive(p)}
                    disabled={saving}
                    title="Desactivar oculta el producto en Caja"
                  >
                    {p.active ? "Desactivar" : "Activar"}
                  </button>
                  <button
                    className="border rounded px-3 py-2"
                    onClick={() => hardDelete(p)}
                    disabled={saving}
                  >
                    Eliminar
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
