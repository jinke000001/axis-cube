import { memo } from "react";
import { ChevronRight, Search, X } from "lucide-react";
import { CFOP_CASES, type CFOPCase, type CFOPStage } from "../learning/cfop-library";
import { CFOPDiagram } from "../site/CFOPDiagram";
import { getCaseFormulas } from "../demonstrator/catalog";
import { availableDemonstrationCount, isDemonstrationAvailable } from "../wuji-exhibition-u8-r1/availability";

const stages: CFOPStage[] = ["F2L", "OLL", "PLL"];
const stageNames = { F2L: "前两层", OLL: "顶面定向", PLL: "顶层换位" };

export const FormulaCatalogue = memo(function FormulaCatalogue({
  compact,
  filter,
  query,
  selectedCaseId,
  onFilter,
  onQuery,
  onChoose,
  onClose,
}: {
  compact: boolean;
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
    <>
      <div className="cd-library-title">
        <div>
          <span className="cd-kicker">FORMULA INDEX</span>
          <h2>选择情形</h2>
        </div>
        {compact && (
          <button className="cd-icon" onClick={onClose} aria-label="关闭公式选择">
            <X size={20} />
          </button>
        )}
      </div>
      <div className="cd-tabs" aria-label="CFOP 阶段">
        {stages.map((item) => (
          <button key={item} onClick={() => onFilter(item)} aria-pressed={filter === item}>
            <b>{item}</b>
            <span>{CFOP_CASES.filter((c) => c.stage === item).length}</span>
          </button>
        ))}
      </div>
      <label className="cd-search">
        <Search size={16} />
        <input value={query} onChange={(event) => onQuery(event.target.value)} placeholder="编号、情形或公式" aria-label="搜索公式" />
        {query && (
          <button onClick={() => onQuery("")} aria-label="清空搜索">
            <X size={15} />
          </button>
        )}
      </label>
      <div className="cd-list-caption">
        <span>{stageNames[filter]}</span>
        <span>{filtered.length} 个情形</span>
      </div>
      <div className="cd-case-list">
        {filtered.length ? filtered.map((item) => (
          <button
            className={`cd-case ${selectedCaseId === item.id ? "is-selected" : ""}`}
            key={item.id}
            onClick={() => onChoose(item)}
            aria-current={selectedCaseId === item.id ? "true" : undefined}
            aria-label={`${item.stage} ${String(item.sourceNumber).padStart(2, "0")} ${item.name}`}
          >
            <CFOPDiagram example={item} />
            <span>
              <small>{item.stage} {String(item.sourceNumber).padStart(2, "0")}</small>
              <strong>{item.name}</strong>
              <em className={getCaseFormulas(item.id).some((record) => isDemonstrationAvailable(record.id)) ? "cd-availability-ready" : ""}>
                {isDemonstrationAvailable(item.id) ? "指法演示可播放" : getCaseFormulas(item.id).some((record) => isDemonstrationAvailable(record.id)) ? "替代式演示已开放" : "演示校准中"}
                {item.alternateAlgorithms?.length ? " · 含替代公式" : ""}
              </em>
            </span>
            <ChevronRight size={14} />
          </button>
        )) : <p className="cd-empty">没有匹配的情形。试试编号或清空搜索。</p>}
      </div>
      <div className="cd-library-footer">
        <span className="cd-status-dot" /> 119 情形 · {availableDemonstrationCount} 段演示
      </div>
    </>
  );
});
