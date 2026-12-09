import { memo } from "react";
import { ChevronRight, Search, X } from "lucide-react";
import {
  CFOP_CASES,
  type CFOPCase,
  type CFOPStage,
} from "../learning/cfop-library";
import { CFOPDiagram } from "../site/CFOPDiagram";
import { getCaseFormulas } from "../demonstrator/catalog";
import {
  availableDemonstrationCount,
  isDemonstrationAvailable,
} from "../wuji-exhibition-u8-r1/availability";

const STAGES: CFOPStage[] = ["F2L", "OLL", "PLL"];
const STAGE_LABELS: Record<CFOPStage, string> = {
  F2L: "前两层构型",
  OLL: "顶面定向",
  PLL: "顶层置换",
};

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
  const filtered = CFOP_CASES.filter(
    (item) =>
      item.stage === filter &&
      (!needle ||
        `${item.stage} ${String(item.sourceNumber).padStart(2, "0")} ${item.sourceNumber} ${item.name} ${item.category} ${item.algorithm} ${item.recognition}`
          .toLowerCase()
          .includes(needle)),
  );
  const activeStageIndex = Math.max(0, STAGES.indexOf(filter));

  return (
    <div className="u11-drawer-shell">
      <div className="u11-drawer-head">
        <div>
          <span className="u11-kicker">ARCHIVE · 119 CASES</span>
          <h2>机械指法档案</h2>
        </div>
        <button
          type="button"
          className="u11-plain-icon-btn"
          onClick={onClose}
          aria-label="关闭档案目录"
        >
          <X size={18} />
        </button>
      </div>

      {/* Segmented Lens Switcher for F2L / OLL / PLL */}
      <div
        className="u11-segmented"
        role="group"
        aria-label="CFOP 阶段筛选"
        style={{ "--seg-count": STAGES.length, "--seg-index": activeStageIndex } as React.CSSProperties}
      >
        <span className="u11-segmented-lens" aria-hidden="true" />
        {STAGES.map((stage) => (
          <button
            type="button"
            key={stage}
            onClick={() => onFilter(stage)}
            aria-pressed={filter === stage}
          >
            <b>{stage}</b>
            <span>{CFOP_CASES.filter((c) => c.stage === stage).length}</span>
          </button>
        ))}
      </div>

      {/* Tier 2 Frosted Search Input */}
      <label className="lg-input u11-search-pill">
        <Search size={15} aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          placeholder="检索编号、构型或公式…"
          aria-label="搜索公式"
        />
        {query && (
          <button
            type="button"
            className="u11-clear-btn"
            onClick={() => onQuery("")}
            aria-label="清空搜索"
          >
            <X size={14} />
          </button>
        )}
      </label>

      <div className="u11-list-meta">
        <span>{STAGE_LABELS[filter]}</span>
        <span>{filtered.length} 件展品</span>
      </div>

      {/* Red Line #1: Dense scrollable index sits on a plain high-contrast plate, zero glass-on-glass */}
      <div className="u11-plain-panel u11-case-scroll">
        {filtered.length ? (
          filtered.map((item) => {
            const available =
              isDemonstrationAvailable(item.id) ||
              getCaseFormulas(item.id).some((rec) =>
                isDemonstrationAvailable(rec.id),
              );
            const selected = selectedCaseId === item.id;
            return (
              <button
                type="button"
                key={item.id}
                className={`u11-case-row ${selected ? "is-selected" : ""}`}
                onClick={() => onChoose(item)}
                aria-current={selected ? "true" : undefined}
                aria-label={`${item.stage} ${String(item.sourceNumber).padStart(2, "0")} ${item.name}`}
              >
                <div className="u11-case-thumb">
                  <CFOPDiagram example={item} />
                </div>
                <span className="u11-case-copy">
                  <small>
                    {item.stage} · {String(item.sourceNumber).padStart(2, "0")}
                  </small>
                  <strong>{item.name}</strong>
                  <em>
                    {available ? "可演出" : "校准中"}
                    {item.alternateAlgorithms?.length ? " · 含替代变式" : ""}
                  </em>
                </span>
                <ChevronRight size={15} className="u11-row-chevron" aria-hidden="true" />
              </button>
            );
          })
        ) : (
          <p className="u11-empty-search">未找到匹配构型，请更换编号或清空检索。</p>
        )}
      </div>

      <div className="u11-drawer-foot">
        <span className="u11-status-dot" aria-hidden="true" />
        <span>
          GAN 原表 119 构型 · {availableDemonstrationCount} 段机械演出全部开放
        </span>
      </div>
    </div>
  );
});
