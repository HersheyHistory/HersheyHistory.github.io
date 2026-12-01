// One photo of a site: choose or replace it, take it off the site, and say
// where the Historical Society's yellow circle is on it.
import { useId, useRef, useState } from "react";
import { Button, Notice } from "./ui.jsx";

export default function PhotoField({ label, help, path, focus, photoUrl, onUpload, onRemove, onFocusChange }) {
  const inputId = useId();
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [marking, setMarking] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const choose = async (file) => {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      await onUpload(file);
      setMarking(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const onImageClick = (e) => {
    if (!marking) return;
    const box = e.currentTarget.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
    const y = Math.min(1, Math.max(0, (e.clientY - box.top) / box.height));
    onFocusChange({ x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000 });
    setMarking(false);
  };

  const fileInput = (
    <input
      id={inputId}
      ref={inputRef}
      type="file"
      accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
      className="sr-only"
      onChange={(e) => choose(e.target.files[0])}
    />
  );

  return (
    <div className="grid gap-3 min-w-0">
      <div>
        <div className="text-[15px] font-bold">{label}</div>
        {help && <p className="text-[14px] leading-snug text-[#3c2415]/65">{help}</p>}
      </div>

      {busy && <Notice>Getting the photo ready and uploading it. This can take a few seconds…</Notice>}
      {error && <Notice tone="error">{error}</Notice>}

      {path ? (
        <>
          <div
            className={`relative overflow-hidden rounded-xl border-2 border-[#d4a574]/60 bg-[#efe0c6] ${marking ? "cursor-crosshair ring-4 ring-[#e8c21a]" : ""}`}
            onClick={onImageClick}
          >
            <img src={photoUrl(path)} alt={label} className="block w-full h-auto" />
            {focus && (
              <span
                className="pointer-events-none absolute h-9 w-9 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow-[0_0_0_3px_#3c2415]"
                style={{ left: `${focus.x * 100}%`, top: `${focus.y * 100}%` }}
                aria-hidden="true"
              />
            )}
          </div>
          <p className="text-[13px] text-[#3c2415]/55 break-all">{path}</p>

          <div className="rounded-xl bg-[#fff8e7] px-4 py-3 text-[15px] leading-relaxed">
            <b>Yellow circle:</b>{" "}
            {marking
              ? "Click the middle of the yellow circle on the photo."
              : focus
                ? "marked on the photo. The game keeps it in view."
                : "none. If the photo has a yellow circle drawn on it, mark it so the game keeps it in view."}
            <div className="mt-2 flex flex-wrap gap-2">
              <Button onClick={() => setMarking((m) => !m)}>
                {marking ? "Cancel" : focus ? "Move the mark" : "Mark the circle"}
              </Button>
              {focus && !marking && (
                <Button kind="quiet" onClick={() => onFocusChange(null)}>
                  This photo has no circle
                </Button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {fileInput}
            <Button onClick={() => inputRef.current.click()} disabled={busy}>
              Use a different photo
            </Button>
            <Button kind="quiet" onClick={onRemove} disabled={busy}>
              Take this photo off the site
            </Button>
          </div>
        </>
      ) : (
        <div
          className={`grid place-items-center gap-3 rounded-xl border-2 border-dashed px-4 py-8 text-center ${dragOver ? "border-[#8b5a2b] bg-[#fff1d6]" : "border-[#d4a574] bg-[#fffdf8]"}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            choose(e.dataTransfer.files[0]);
          }}
        >
          {fileInput}
          <p className="text-[15px] text-[#3c2415]/70">No photo yet. Drag one here, or:</p>
          <Button kind="primary" onClick={() => inputRef.current.click()} disabled={busy}>
            Choose a photo
          </Button>
        </div>
      )}
    </div>
  );
}
