import { useEffect, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import "leaflet/dist/leaflet.css";
import { Button } from "@/components/ui/button";
import type { HouseStatus } from "./StatusBadge";
import { statusLabel } from "./StatusBadge";

export type MapHouse = { id: string; label: string; street: string; shortLabel?: string; lat: number; lng: number; status: HouseStatus; detail: string; amount: string; window: string };
export function HouseMap({ houses, onOpen, selected = null, fitSignal = 0 }: { houses: MapHouse[]; onOpen: (id: string) => void; selected?: string | null; fitSignal?: number }) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const current = useRef({ houses, onOpen, selected });
  current.current = { houses, onOpen, selected };
  const [tileError, setTileError] = useState(false);
  const redraw = useRef<(() => void) | null>(null);
  useEffect(() => {
    let cancelled = false;
    const roots: Root[] = [];
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !el.current) return;
      const map = L.map(el.current, { scrollWheelZoom: false, maxZoom: 19 });
      mapRef.current = map;
      const layer = L.layerGroup().addTo(map);
      let errors = 0;
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap contributors" }).on("tileerror", () => { if (++errors > 3) setTileError(true); }).addTo(map);
      const draw = () => {
        roots.splice(0).forEach(r => r.unmount()); layer.clearLayers();
        const { houses: hs, onOpen: open } = current.current;
        // Pixel-distance clustering: markers closer than 36px at the current zoom are grouped.
        const clusters: { pt: import("leaflet").Point; items: MapHouse[] }[] = [];
        hs.forEach(h => {
          const pt = map.latLngToContainerPoint([h.lat, h.lng]);
          const c = clusters.find(c => c.pt.distanceTo(pt) < 36);
          if (c) c.items.push(h); else clusters.push({ pt, items: [h] });
        });
        const singles: MapHouse[] = [];
        clusters.forEach(({ items }) => {
          if (items.length === 1) { singles.push(items[0]!); return; }
          const center = L.latLng(items.reduce((s,h) => s+h.lat,0)/items.length, items.reduce((s,h) => s+h.lng,0)/items.length);
          const node = document.createElement("div"); node.className = "house-cluster"; node.textContent = String(items.length);
          node.setAttribute("role","button"); node.setAttribute("aria-label", `${items.length} xonadon guruhi`);
          const atMax = map.getZoom() >= map.getMaxZoom() - 1 || items.every(h => Math.abs(h.lat-items[0]!.lat) < 1e-6 && Math.abs(h.lng-items[0]!.lng) < 1e-6);
          const m = L.marker(center, { icon: L.divIcon({ html: node, className: "", iconSize: [36,36] }) }).bindTooltip(`${items.length} xonadon`).addTo(layer);
          if (atMax) {
            const popup = document.createElement("div"); const root = createRoot(popup); roots.push(root);
            root.render(<div className="space-y-1 font-sans text-sm"><strong>Bir joydagi xonadonlar</strong><ul>{items.map(h => <li key={h.id}><Button size="sm" variant="link" className="h-auto px-0" onClick={() => open(h.id)}>{h.shortLabel ?? `${h.street} · ${h.label}-uy`}</Button></li>)}</ul></div>);
            m.bindPopup(popup);
          } else {
            m.on("click", () => map.fitBounds(items.map(h => [h.lat,h.lng] as [number,number]), { padding: [50,50], maxZoom: map.getMaxZoom() }));
          }
        });
        singles.forEach(h => {
          const node=document.createElement("div"); node.className=`house-marker house-marker-${h.status}${h.id===current.current.selected?" house-marker-selected":""}`; node.textContent=h.label; node.setAttribute("aria-label",`${h.shortLabel??`${h.street}, ${h.label}-uy`}: ${statusLabel(h.status)}`); node.title=h.shortLabel??h.label;
          if(h.status==='disputed'){const badge=document.createElement('span');badge.className='house-warning';badge.textContent='⚠';node.append(badge);}
          const popup=document.createElement("div"); const root=createRoot(popup); roots.push(root);
          root.render(<div className="space-y-2 font-sans text-sm"><strong>{h.shortLabel??`${h.street}, ${h.label}-uy`}</strong><p>{statusLabel(h.status)}</p><p>{h.detail}</p><p>Miqdor: {h.amount}</p><p>Keyingi yig‘ish: {h.window}</p><Button size="sm" onClick={()=>open(h.id)}>Operatsion tafsilotlar</Button></div>);
          L.marker([h.lat,h.lng],{icon:L.divIcon({html:node,className:"",iconSize:[30,30]})}).bindPopup(popup).on("click",()=>open(h.id)).addTo(layer);
        });
      };
      redraw.current=draw; map.on("zoomend",draw);
      const hs=current.current.houses;
      if(hs.length) map.fitBounds(hs.map(h=>[h.lat,h.lng] as [number,number]),{padding:[35,35],maxZoom:17}); else map.setView([40.126,67.838],16);
      draw();
    })();
    return () => { cancelled=true; redraw.current=null; roots.splice(0).forEach(r=>r.unmount()); mapRef.current?.remove(); mapRef.current=null; };
  }, []);
  const selection = houses.map(h=>h.id).join(',');
  useEffect(()=>{const map=mapRef.current;if(map && houses.length)map.fitBounds(houses.map(h=>[h.lat,h.lng] as [number,number]),{padding:[35,35],maxZoom:17});},[selection, fitSignal]);
  useEffect(()=>{redraw.current?.();},[houses, selected]);
  return <div><div ref={el} className="h-80 w-full overflow-hidden rounded-lg border bg-muted" role="region" aria-label="Xonadonlar xaritasi" />{tileError && <p role="status" className="mt-2 text-sm text-status-warn">Xarita plitalari yuklanmadi. Ro‘yxat va rejalashtirish ishlashda davom etadi.</p>}</div>;
}
