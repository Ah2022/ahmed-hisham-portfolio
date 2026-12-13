import { useState } from "react";
import { ArrowLeft, ArrowRight, ExternalLink } from "lucide-react";
import "./smcGallery.css";
const views = [
  {
    id: "tower-a",
    label: "Tower A 3D View",
    description: "Drag to orbit · Pinch or use + / − to zoom · Shift-drag or use two fingers to pan.",
  },
  {
    id: "drainage",
    label: "Drainage",
    description: "Tower B drainage network within the Revit model.",
  },
  {
    id: "water-supply",
    label: "Water Supply",
    description: "Tower B water-supply network within the Revit model.",
  },
];
export default function NBCGallery() {
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState(1);
  const view = views[index];
  const select = (next: number) => {
    setIndex(next);
    setZoom(1);
  };
  return (
    <div className="smc-gallery" aria-label="Nile Business City project gallery">
      <div className="smc-gallery-tabs" role="group" aria-label="Nile Business City views">
        {views.map((v, i) => (
          <button
            type="button"
            key={v.id}
            aria-pressed={i === index}
            aria-controls="nbc-gallery-image"
            onClick={() => select(i)}
          >
            {v.label}
          </button>
        ))}
      </div>
      <figure>
        {index === 0 ? (
          <iframe
            id="nbc-gallery-image"
            title="Interactive architectural model of Tower A"
            src="/interactive/nbc/index.html"
            loading="lazy"
            style={{ display: "block", width: "100%", height: "clamp(420px, 70svh, 800px)", border: 0 }}
          />
        ) : (
          <div
            className="smc-gallery-viewport"
            tabIndex={0}
            role="region"
            aria-label="Scrollable Nile Business City model image"
            onKeyDown={e => {
              if (e.target !== e.currentTarget) return;
              if (e.key === "ArrowRight" && zoom === 1) {
                e.preventDefault();
                select(Math.min(index + 1, views.length - 1));
              }
              if (e.key === "ArrowLeft" && zoom === 1) {
                e.preventDefault();
                select(Math.max(index - 1, 0));
              }
            }}
          >
            <img
              id="nbc-gallery-image"
              src={`/images/projects/nbc-${view.id}.webp`}
              alt={`Nile Business City — ${view.label}. ${view.description}`}
              style={{ width: `${zoom * 100}%` }}
              decoding="async"
            />
          </div>
        )}
        <figcaption aria-live="polite">
          <strong>
            {String(index + 1).padStart(2, "0")} / 03 · {view.label}
          </strong>
          <span>{view.description}</span>
        </figcaption>
      </figure>
      <div className="smc-gallery-toolbar">
        <button
          type="button"
          disabled={index === 0}
          onClick={() => select(index - 1)}
        >
          <ArrowLeft size={16} aria-hidden="true" /> Previous
        </button>
        {index === 0 ? (
          <a href="/interactive/nbc/index.html" target="_blank" rel="noopener noreferrer">
            Open 3D view <ExternalLink size={15} aria-hidden="true" />
          </a>
        ) : (
          <>
            <label htmlFor="nbc-image-zoom">
              Zoom {Math.round(zoom * 100)}%
              <input
                id="nbc-image-zoom"
                type="range"
                min="1"
                max="2.5"
                step="0.25"
                value={zoom}
                onChange={e => setZoom(Number(e.target.value))}
              />
            </label>
            <a
              href={`/images/projects/nbc-${view.id}.webp`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Full resolution <ExternalLink size={15} aria-hidden="true" />
            </a>
          </>
        )}
        <button
          type="button"
          disabled={index === views.length - 1}
          onClick={() => select(index + 1)}
        >
          Next <ArrowRight size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
