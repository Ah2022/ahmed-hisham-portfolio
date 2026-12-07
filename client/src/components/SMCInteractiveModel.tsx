import { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowUpRight, Box, Maximize2, X } from "lucide-react";
import "./smcInteractiveModel.css";

export default function BuildingInteractiveModel({ project = "smc" }: { project?: "smc" | "ceer" }) {
  const ceer = project === "ceer";
  const name = ceer ? "CEER Supplier Park" : "SMC hospital";
  const viewerUrl = ceer ? "/interactive/ceer/index.html" : "/interactive/smc/architectural-teardown.html";
  const [open, setOpen] = useState(false);
  const [fullscreenError, setFullscreenError] = useState("");
  const frame = useRef<HTMLIFrameElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const closeFromViewer = (event: MessageEvent) => {
      if (event.origin === location.origin && event.source === frame.current?.contentWindow &&
          event.data?.type === `${project}-viewer-close`) setOpen(false);
    };
    addEventListener("message", closeFromViewer);
    return () => removeEventListener("message", closeFromViewer);
  }, [open, project]);
  async function fullscreen() {
    try {
      if (!panel.current?.requestFullscreen) throw new Error("unavailable");
      await panel.current.requestFullscreen();
      setFullscreenError("");
    } catch {
      setFullscreenError("Fullscreen is unavailable here. Use Open in new tab for a larger view.");
    }
  }
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <section className="smc-interactive" aria-label={`${name} interactive building anatomy`}>
        <div className="smc-interactive-poster">
          <img src={ceer ? "/interactive/ceer/overview.webp" : "/images/projects/smc-model.webp"} alt={`${name} architectural model`} loading="lazy" />
          <span><Box size={16} aria-hidden="true" /> INTERACTIVE 3D</span>
        </div>
        <div className="smc-interactive-copy">
          <span className="demo-badge">{ceer ? "CEER / PL2" : "SMC / BUILDING ANATOMY"}</span>
          <h3>{ceer ? "Architecture and façade" : <>Explore the building.<br />Reveal the systems.</>}</h3>
          <p>{ceer ? "Orbit the PL2 building or isolate its exterior cladding and glazing." : "Orbit the hospital, reveal its systems, or step inside the Basement 5 parking level."}</p>
          <Dialog.Trigger asChild>
            <button className="smc-launch"><Box size={18} aria-hidden="true" /> Launch interactive 3D <ArrowUpRight size={18} aria-hidden="true" /></button>
          </Dialog.Trigger>
          {!ceer && <small>Explore the reconstructed façade in 3DView2. Play tour crosses the whole of Basement 5 in cutaway, then follows the parking aisles at eye level in the detailed 3DView model.</small>}
        </div>
      </section>
      <Dialog.Portal>
        <Dialog.Overlay className="smc-viewer-overlay" />
        <Dialog.Content ref={panel} className="smc-viewer-dialog" onCloseAutoFocus={() => setFullscreenError("")}>
          <div className="smc-viewer-toolbar">
            <Dialog.Title>{ceer ? "CEER Supplier Park · PL2" : "SMC · Building anatomy"}</Dialog.Title>
            <div>
              <button onClick={fullscreen} aria-label="Enter fullscreen"><Maximize2 size={16} aria-hidden="true" /><span>Fullscreen</span></button>
              <a aria-label="Open interactive 3D in new tab" href={viewerUrl} target="_blank" rel="noopener noreferrer"><ArrowUpRight size={16} aria-hidden="true" /><span>Open in new tab</span></a>
              <Dialog.Close aria-label="Close interactive 3D"><X size={20} aria-hidden="true" /></Dialog.Close>
            </div>
          </div>
          <Dialog.Description className="sr-only">{ceer ? "Drag to orbit, zoom in and switch between the architectural model and its façade." : "Interactive hospital model. Drag to orbit, scroll or pinch to zoom, and choose a system. Choose Walk inside for first-person movement. Escape returns to orbit; press it again to close the viewer."}</Dialog.Description>
          {fullscreenError && <p role="status" className="smc-fullscreen-message">{fullscreenError}</p>}
          {open && <iframe ref={frame} src={viewerUrl} title={`${name} interactive 3D model`} allow="fullscreen" />}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
