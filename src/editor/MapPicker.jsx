// Click the map (or drag the pin) to set where a site is.
import { useEffect, useRef } from "react";
import L from "leaflet";

const HERSHEY_CENTER = [40.2859, -76.6503];

const pinIcon = () =>
  L.divIcon({
    className: "hhh-guess",
    html: '<div style="background:#3c2415;width:34px;height:34px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);border:3px solid #fff8e7;box-shadow:0 3px 10px rgba(60,36,21,0.4);display:flex;align-items:center;justify-content:center"><div style="width:10px;height:10px;background:#d4a574;border-radius:50%;transform:rotate(45deg)"></div></div>',
    iconSize: [34, 34],
    iconAnchor: [17, 34],
  });

const round6 = (n) => Math.round(n * 1e6) / 1e6;

export default function MapPicker({ lat, lng, onPick }) {
  const boxRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;
  const hasPoint = Number.isFinite(lat) && Number.isFinite(lng);

  useEffect(() => {
    const map = L.map(boxRef.current, {
      center: hasPoint ? [lat, lng] : HERSHEY_CENTER,
      zoom: hasPoint ? 16 : 13,
      scrollWheelZoom: false,
    });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap",
      maxZoom: 19,
    }).addTo(map);
    map.on("click", (e) => onPickRef.current(round6(e.latlng.lat), round6(e.latlng.lng)));
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // The map is built once; the pin follows lat/lng below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!hasPoint) {
      if (markerRef.current) map.removeLayer(markerRef.current);
      markerRef.current = null;
      return;
    }
    if (!markerRef.current) {
      markerRef.current = L.marker([lat, lng], { icon: pinIcon(), draggable: true }).addTo(map);
      markerRef.current.on("dragend", () => {
        const p = markerRef.current.getLatLng();
        onPickRef.current(round6(p.lat), round6(p.lng));
      });
      if (!map.getBounds().contains([lat, lng])) map.setView([lat, lng], Math.max(map.getZoom(), 15));
    } else {
      markerRef.current.setLatLng([lat, lng]);
    }
  }, [hasPoint, lat, lng]);

  return (
    <div
      ref={boxRef}
      className="h-[340px] w-full overflow-hidden rounded-xl border-2 border-[#d4a574]/60 bg-[#e9dfc8]"
      aria-label="Map. Click where the site is."
    />
  );
}
