import { X } from "lucide-react";
import { CFOPDiagram } from "../site/CFOPDiagram";
import type { FormulaRecord } from "../demonstrator/types";

const showNotation = (text: string) => text.replaceAll("'", "′");

/**
 * Curator Notes & Original GAN Chart Reference Drawer.
 * Follows Liquid Glass Red Line #1: outer frame is Tier 4 heavy frost,
 * while dense reading prose sits on a crisp plain opaque reading plate (>= 7:1 contrast).
 */
export function CuratorDrawer({
  formula,
  onClose,
}: {
  formula: FormulaRecord;
  onClose: () => void;
}) {
  return (
    <div className="u11-drawer-shell">
      <div className="u11-drawer-head">
        <div>
          <span className="u11-kicker">CURATOR NOTES</span>
          <h2>构型档案与原表注记</h2>
        </div>
        <button
          type="button"
          className="u11-plain-icon-btn"
          onClick={onClose}
          aria-label="关闭构型注记"
        >
          <X size={18} />
        </button>
      </div>

      <div className="u11-plain-panel u11-curator-scroll">
        <div className="u11-curator-hero">
          <div className="u11-curator-diagram">
            <CFOPDiagram example={formula.case} />
          </div>
          <div>
            <span className="u11-kicker">
              {formula.case.sourceName} · {formula.label}
            </span>
            <h3>{formula.case.name}</h3>
          </div>
        </div>

        <div className="u11-note-block">
          <h4>原表序列</h4>
          <p className="u11-original-seq">{showNotation(formula.algorithm)}</p>
          <div className="u11-finger-legend">
            <span className="u11-leg-blue">蓝 · 左食指</span>
            <span className="u11-leg-red">红 · 右拇指</span>
            <span className="u11-leg-orange">橙 · 无名指</span>
          </div>
          <p className="u11-note-caption">
            彩色符号保留 GAN 原表指定发力手指，其余换握与支撑动作由三维机械编排补全。
          </p>
        </div>

        <div className="u11-note-block">
          <h4>构型识别</h4>
          <p>{formula.case.recognition}</p>
        </div>

        <div className="u11-note-block">
          <h4>起始持握</h4>
          <p>{formula.case.orientation}</p>
        </div>

        <div className="u11-note-block">
          <h4>终态核验</h4>
          <p>{formula.case.check}</p>
        </div>

        <div className="u11-note-block">
          <h4>展台观察提示</h4>
          <p>
            可拖动任意旋转雕塑或双指缩放；点侧边胶囊快速切换持方、侧面与背面机位。遇到手指遮挡贴片时，可开启「晶透手」以光学玻璃壳透视内部转层。
          </p>
        </div>

        {formula.sources.length > 0 && (
          <div className="u11-sources-list">
            {formula.sources.map((source, index) => (
              <a
                key={`${source.url}-${index}`}
                href={source.url}
                target="_blank"
                rel="noreferrer"
              >
                {source.title} ↗
              </a>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
