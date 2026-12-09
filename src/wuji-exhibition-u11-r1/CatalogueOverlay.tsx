import { memo } from "react";
import { ChevronRight, Search, X } from "lucide-react";
import { CFOP_CASES, type CFOPCase, type CFOPStage } from "../learning/cfop-library";
import { CFOPDiagram } from "../site/CFOPDiagram";
import { getCaseFormulas } from "../demonstrator/catalog";
import { availableDemonstrationCount, isDemonstrationAvailable } from "../wuji-exhibition-u8-r1/availability";
import { curatorCopy } from "./curator-copy";

const stages: CFOPStage[] = ["F2L", "OLL", "PLL"];
const stageNames = { F2L: "前两层", OLL: "顶面定向", PLL: "顶层换位" };

export const CatalogueOverlay = memo(function CatalogueOverlay({
  filter,
  query,
  selectedCaseId,
  onFilter,
  onQuery,
  onChoose,
  onClose,
}: {
  filter: CFOPStage;
  query: string;
  selectedCaseId: string;
  onFilter: (stage: CFOPStage) => void;
  onQuery: (value: string) => void;
  onChoose: (item: CFOPCase) => void;
  onClose: () => void;
}) {
  const needle = query.trim().toLowerCase();
  const filtered = CFOP_CASES.filter((item) => item.stage === filter && (!needle || `${item.stage} ${String(item.sourceNumber).padStart(2, "0")} ${item.sourceNumber} ${item.name} ${item.category} ${item.algorithm} ${item.recognition}`.toLowerCase().includes(needle)));
  return (
    <div className="u11-modal">
      <button className="u11-scrim" tabIndex={-1} aria-label={curatorCopy.close} onClick={onClose} />
      <div className="lg-overlay lg-spot u11-sheet" role="dialog" aria-modal="true" aria-label={curatorCopy.catalogueTitle}>
        <div className="u11-sheet-head">
          <div>
            <span className="u11-kicker">{curatorCopy.indexKicker}</span>
            <h2>{curatorCopy.catalogueTitle}</h2>
          </div>
          <button className="u11-plain" onClick={onClose} aria-label={curatorCopy.close}>
            <X size={18} />
          </button>
        </div>
        <div className="u11-tabs" role="group" aria-label="CFOP 阶段">
          {stages.map((item) => (
            <button key={item} onClick={() => onFilter(item)} aria-pressed={filter === item}>
              <b>{item}</b>
              <span>{CFOP_CASES.filter((entry) => entry.stage === item).length}</span>
            </button>
          ))}
        </div>
        <label className="lg-input u11-search">
          <Search size={16} />
          <input data-autofocus value={query} onChange={(event) => onQuery(event.target.value)} placeholder={curatorCopy.searchPlaceholder} aria-label={curatorCopy.search} />
          {query && (
            <button type="button" onClick={() => onQuery("")} aria-label={curatorCopy.clearSearch}>
              <X size={15} />
            </button>
          )}
        </label>
        <div className="u11-plain-panel">
          <div className="u11-list-caption">
            <span>{stageNames[filter]}</span>
            <span>{filtered.length} 个情形</span>
          </div>
          <div className="u11-case-list">
            {filtered.length ? filtered.map((item) => {
              const ready = isDemonstrationAvailable(item.id);
              const alternate = getCaseFormulas(item.id).some((record) => isDemonstrationAvailable(record.id));
              return (
                <button
                  className={`u11-case ${selectedCaseId === item.id ? "is-selected" : ""}`}
                  key={item.id}
                  onClick={() => onChoose(item)}
                  aria-current={selectedCaseId === item.id ? "true" : undefined}
                  aria-label={`${item.stage} ${String(item.sourceNumber).padStart(2, "0")} ${item.name}`}
                >
                  <CFOPDiagram example={item} />
                  <span>
                    <small>{item.stage} {String(item.sourceNumber).padStart(2, "0")}</small>
                    <strong>{item.name}</strong>
                    <em>
                      {ready ? "可播放" : alternate ? "替代式可播放" : curatorCopy.calibrating}
                      {item.alternateAlgorithms?.length ? " · 含替代式" : ""}
                    </em>
                  </span>
                  <ChevronRight size={14} />
                </button>
              );
            }) : <p className="u11-empty-search">{curatorCopy.emptySearch}</p>}
          </div>
          <div className="u11-list-foot">119 情形 · {availableDemonstrationCount} 段演示</div>
        </div>
      </div>
    </div>
  );
});
