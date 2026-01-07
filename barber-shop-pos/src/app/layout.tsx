// src/app/layout.tsx
import "./globals.css";
import Link from "next/link";

export const metadata = {
  title: "Ventas Barbería",
  description: "POS simple con productos, historial y órdenes de compra",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es">
      <body className="bg-white text-black">
        <header className="border-b">
          <div className="mx-auto max-w-5xl px-4 py-3 flex items-center justify-between">
            <div className="font-semibold">Ventas Barbería</div>

            <nav className="flex gap-2">
              <Link
                href="/sales"
                className="border px-3 py-1 rounded hover:bg-gray-100"
              >
                Caja
              </Link>
              <Link
                href="/products"
                className="border px-3 py-1 rounded hover:bg-gray-100"
              >
                Productos
              </Link>
              <Link
                href="/history"
                className="border px-3 py-1 rounded hover:bg-gray-100"
              >
                Historial
              </Link>
              <Link
                href="/purchase-orders"
                className="border px-3 py-1 rounded hover:bg-gray-100"
              >
                Órdenes compra
              </Link>
            </nav>
          </div>
        </header>

        <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
      </body>
    </html>
  );
}
