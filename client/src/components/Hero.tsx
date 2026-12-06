import { useEffect, useRef, useState, type CSSProperties } from "react";
import InteractivePortrait from "./InteractivePortrait";
import { heroModes } from "./heroModes";
import "./hero.css";
import "./nqtHero.css";

const modes = ["Building", "Structure", "MEP", "Clashes", "Automation"] as const;
type Mode = (typeof modes)[number];
const serviceLayers = [
  { id: "fire", label: "Fire protection", color: "#b8382b" },
  { id: "drainage", label: "Drainage & vent", color: "#177052" },
  { id: "hvac", label: "HVAC", color: "#306688" },
] as const;
type ServiceId = (typeof serviceLayers)[number]["id"];
const summaries: Record<Mode, string> = {
  Building: "Explore the complete NQT building, from the glazed entrance façade to the roof and site.",
  Structure: "The concrete frame, walls and floor openings share the architectural model’s Revit coordinates.",
  MEP: "Inspect sprinkler branches and pump equipment, soil and vent pipes, and HVAC ductwork over the structural frame.",
  Clashes: "The coordination sandbox demonstrates issue inspection. An NQT clash viewpoint is pending.",
  Automation: "Explore the tools behind model checks, plumbing calculations and clash reporting.",
};

export default function Hero() {
  const [mode, setMode] = useState<Mode>("Building");
  const frame = useRef<HTMLIFrameElement>(null);
  const layer = mode === "Structure" ? "structure" : mode === "MEP" ? "mep" : "building";
  const [enabled, setEnabled] = useState<ServiceId[]>(["fire", "drainage", "hvac"]);
  const [staticView, setStaticView] = useState(false);
  const toggle = (id: ServiceId) => setEnabled(previous => previous.includes(id) ? previous.filter(item => item !== id) : [...previous, id]);
  const detail = heroModes.find(item => item.id === mode.toLowerCase());
  useEffect(() => {
    const send = () => frame.current?.contentWindow?.postMessage({ type: "nqt-mode", layer, systems: enabled }, window.location.origin);
    const onReady = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return;
      if (event.data?.type === "nqt-ready") send();
      if (event.data?.type === "nqt-display") setStaticView(event.data.static === true);
    };
    send();
    window.addEventListener("message", onReady);
    return () => window.removeEventListener("message", onReady);
  }, [layer, enabled]);
  return (
    <section id="hero" className="interactive-hero nqt-hero" style={{ "--hero-accent": detail?.color ?? "#8edbd1" } as CSSProperties} aria-labelledby="nqt-title">
      <div className="container nqt-layout">
        <div className="hero-intro nqt-intro">
          <div className="hero-eyebrow"><span /> CAIRO, EGYPT · BIM &amp; AUTOMATION</div>
          <h1 id="nqt-title">Ahmed <span>Hisham.</span></h1>
          <p className="hero-role">BIM Engineer &amp; Revit Add-in Developer</p>
          <p className="hero-value">I coordinate plumbing and fire protection in Revit and build tools that help teams resolve clashes.</p>
          <div className="hero-ctas"><a className="hero-cta-primary" href="#projects">Explore BIM Work <span aria-hidden="true">↗</span></a></div>
        </div>
        <div className="nqt-explorer">
          <div className="nqt-heading"><strong>The Coordinated Building</strong><span>NQT · Revit model</span></div>
          <iframe ref={frame} src="/interactive/nqt/index.html" title="NQT interactive building. Rotate, zoom and reset the model." className="nqt-frame" />
          <div className="nqt-tabs" role="group" aria-label="Building visualization mode">
            {modes.map(item => <button key={item} type="button" aria-pressed={item === mode} aria-controls="nqt-summary" onClick={() => setMode(item)}>{item}</button>)}
          </div>
          {mode === "MEP" && (
            <div className="nqt-systems" role="group" aria-label="Visible MEP systems">
              {serviceLayers.map(system => (
                <button key={system.id} type="button" disabled={staticView} aria-pressed={staticView || enabled.includes(system.id)} onClick={() => toggle(system.id)}>
                  <span className="nqt-swatch" style={{ backgroundColor: system.color }} aria-hidden="true" />{system.label}
                </button>
              ))}
            </div>
          )}
          <div id="nqt-summary" className="nqt-summary" aria-live="polite" aria-atomic="true">
            <strong>{mode === "Building" ? "Architectural overview" : mode === "Structure" ? "Structural overview" : mode === "MEP" ? "Coordinated services" : mode + " workflow"}</strong>
            <p>{summaries[mode]} {mode === "MEP" && staticView && "The static view shows all three systems."}{mode === "Clashes" && <a href="#clash-demo">Inspect the demo ↗</a>}{mode === "Automation" && <a href="#automation-tools">View tools ↗</a>}</p>
          </div>
          {detail && (
            <details className="nqt-workflow" key={mode}>
              <summary>Portfolio experience in {mode.toLowerCase()}</summary>
              <p>{detail.description}</p>
              <ul>{detail.metrics.map(metric => <li key={metric.label}><strong>{metric.value}</strong> · {metric.label}</li>)}</ul>
            </details>
          )}
        </div>
        <div className="nqt-secondary">
          <InteractivePortrait color={detail?.color ?? "#8edbd1"} />
          <nav aria-label="More about Ahmed"><a href="#automation-tools">Automation tools</a><a href="/documents/ahmed-hisham-cv.pdf" download>Download CV</a><a href="#contact">Get in touch</a></nav>
        </div>
      </div>
    </section>
  );
}
