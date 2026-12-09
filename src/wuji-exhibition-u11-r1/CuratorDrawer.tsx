import { ArrowLeft, X } from "lucide-react";
import { CFOPDiagram } from "../site/CFOPDiagram";
import type { FormulaRecord } from "../demonstrator/types";
import { curatorCopy } from "./curator-copy";

const showNotation = (text: string) => text.replaceAll("'", "′");

export function CuratorDrawer({
  formula,
  onClose,
}: {
  formula: FormulaRecord;
  onClose: () => void;
}) {
  return (
    <div className="u11-modal">
      <button className="u11-scrim" tabIndex={-1} aria-label={curatorCopy.close} onClick={onClose} />
      <div className="lg-overlay lg-spot u11-sheet u11-drawer" role="dialog" aria-modal="true" aria-label={curatorCopy.curatorTitle}>
        <div className="u11-sheet-head">
          <button className="u11-plain" aria-label={curatorCopy.backToStage} onClick={onClose}>
            <ArrowLeft size={18} />
          </button>
          <span>{curatorCopy.curatorTitle}</span>
          <button className="u11-plain" aria-label={curatorCopy.close} onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <div className="u11-prose">
          <div className="u11-prose-case">
            <CFOPDiagram example={formula.case} />
            <div>
              <span className="u11-kicker">{formula.case.sourceName}</span>
              <h2>{formula.case.name}</h2>
            </div>
          </div>
          <h3>{curatorCopy.recognition}</h3>
          <p>{formula.case.recognition}</p>
          <h3>{curatorCopy.grip}</h3>
          <p>{formula.case.orientation}</p>
          <h3>{curatorCopy.formula} · {formula.label}</h3>
          <p className="u11-original">{showNotation(formula.algorithm)}</p>
          <div className="u11-legend">
            <span className="is-blue">{curatorCopy.legendBlue}</span>
            <span className="is-red">{curatorCopy.legendRed}</span>
            <span className="is-orange">{curatorCopy.legendOrange}</span>
          </div>
          <p className="u11-note">{curatorCopy.legendNote}</p>
          <h3>{curatorCopy.check}</h3>
          <p>{formula.case.check}</p>
          <h3>{curatorCopy.framing}</h3>
          <p>{curatorCopy.framingBody}</p>
          <div className="u11-sources">
            {formula.sources.map((source, index) => (
              <a key={`${source.url}-${index}`} href={source.url} target="_blank" rel="noreferrer">
                {source.title} ↗
              </a>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
