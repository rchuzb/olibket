import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import type { HouseStatus } from "./StatusBadge";
import { statusLabel } from "./StatusBadge";

export type MapHouse = { id: string; label: string; lat: number; lng: number; status: HouseStatus; detail: string };
const color: Record<HouseStatus, string> = { red: "#c0392b", yellow: "#b7791f", green: "#2f855a", gray: "#718096", disputed: "#c05621" };
const glyph: Record<HouseStatus, string> = { red: "!", yellow: "?", green: "✓", gray: "–", disputed: "⚠" };

export function HouseMap({ houses }: { houses: MapHouse[] }) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const layerRef = useRef<import("leaflet").LayerGroup | null>(null);
  const [tileError, setTileError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !el.current || mapRef.current) return;
      const map = L.map(el.current, { scrollWheelZoom: false }).setView([41.3111, 69.2797], 17);
      const tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap contributors" });
      let errors = 0;
      tiles.on("tileerror", () => { errors++; if (errors > 3) setTileError(true); });
      tiles.addTo(map);
      mapRef.current = map;
      layerRef.current = L.layerGroup().addTo(map);
      draw(L);
    })();
    return () => { cancelled = true; mapRef.current?.remove(); mapRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const draw = (L: typeof import("leaflet")) => {
    const layer = layerRef.current;
    if (!layer) return;
    layer.clearLayers();
    houses.forEach((h) => {
      const icon = L.divIcon({
        className: "",
        html: `<div style="background:${color[h.status]};color:#fff;border:2px solid #fff;border-radius:9999px;width:30px;height:30px;display:grid;place-items:center;font:700 12px Inter,sans-serif;box-shadow:0 1px 4px rgba(0,0,0,.35)" aria-label="${h.label}: ${statusLabel(h.status)}">${h.label}<span style="position:absolute;margin:-26px -26px 0 0;font-size:10px;background:#fff;color:${color[h.status]};border-radius:9999px;width:14px;height:14px;display:grid;place-items:center">${glyph[h.status]}</span></div>`,
        iconSize: [30, 30],
      });
      L.marker([h.lat, h.lng], { icon }).bindPopup(`<strong>${h.label}-uy</strong><br/>${statusLabel(h.status)}<br/>${h.detail}`).addTo(layer);
    });
  };

  useEffect(() => {
    (async () => { const L = (await import("leaflet")).default; draw(L); })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [houses]);

  return (
    <div className="relative">
      <div ref={el} className="h-80 w-full overflow-hidden rounded-lg border bg-muted" role="region" aria-label="Xonadonlar xaritasi" />
      {tileError && <p className="mt-2 text-xs text-status-warn">Xarita plitalari yuklanmadi. Ro‘yxat ko‘rinishi to‘liq ishlaydi.</p>}
    </div>
  );
}
