import { useEffect, useRef } from "react";
import { getCFOPCase, type CFOPStage } from "../learning/cfop-library";
import { CFOPDiagram } from "../site/CFOPDiagram";
import { aufLabel, withAuf, type QuarterTurns } from "../wuji-drill/recognition";
import type { DrillCard } from "../wuji-drill/session";

const stages: CFOPStage[] = ["F2L", "OLL", "PLL"];

export function DrillPanel({
  stage,
  onlyWeak,
  card,
  picked,
  watching,
  sessionSeen,
  sessionCorrect,
  dueWeak,
  note,
  onStage,
  onOnlyWeak,
  onPick,
  onNext,
  onWatch,
}: {
  stage: CFOPStage;
  onlyWeak: boolean;
  card: DrillCard | null;
  picked: string | null;
  watching: boolean;
  sessionSeen: number;
  sessionCorrect: number;
  dueWeak: number;
  note: string;
  onStage: (stage: CFOPStage) => void;
  onOnlyWeak: (value: boolean) => void;
  onPick: (id: string) => void;
  onNext: () => void;
  onWatch: () => void;
}) {
  const answer = card ? getCFOPCase(card.caseId) : undefined;
  const resultRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    resultRef.current?.scrollIntoView({ block: "nearest" });
  }, [picked, card?.caseId]);
  if (watching && answer && card) {
    return (
      <div className="drill-watch" role="status">
        <span>{answer.stage} {String(answer.sourceNumber).padStart(2, "0")} · {aufLabel(card.turns)}</span>
        <button className="cd-play" onClick={onNext}>下一题</button>
      </div>
    );
  }
  return (
    <section className="drill-card" aria-label="认图跟练">
      <div className="drill-toolbar">
        <div className="cd-tabs" aria-label="跟练阶段">
          {stages.map((item) => (
            <button key={item} aria-pressed={stage === item} onClick={() => onStage(item)}>{item}</button>
          ))}
        </div>
        <button className={onlyWeak ? "is-on" : ""} aria-pressed={onlyWeak} onClick={() => onOnlyWeak(!onlyWeak)}>只练刚错过的</button>
      </div>
      <p className="drill-lead">先看图，再选出原表情形。顶层角度会变，认的是情形本身，不是图的固定朝向。</p>
      {!card || !answer ? (
        onlyWeak ? (
          <div className="drill-empty">
            <h2>还没有刚错过的情形</h2>
            <p>先做几题。答错的会回到这里，答对的会先歇一会儿。</p>
            <button className="cd-play" onClick={() => onOnlyWeak(false)}>练习这一阶段的全部</button>
          </div>
        ) : <p className="drill-lead">正在准备这一题。</p>
      ) : (
        <>
          <div className="drill-figure">
            <CFOPDiagram example={withAuf(answer, card.turns)} />
          </div>
          <div className="drill-choices" role="group" aria-label="四个情形">
            {card.choiceIds.map((id, index) => {
              const item = getCFOPCase(id);
              if (!item) return null;
              const chosen = picked === id;
              const right = picked !== null && id === card.caseId;
              return (
                <button
                  key={id}
                  className={`drill-choice ${right ? "is-right" : ""} ${chosen && !right ? "is-wrong" : ""}`}
                  disabled={picked !== null}
                  onClick={() => onPick(id)}
                >
                  <strong>{item.stage} {String(item.sourceNumber).padStart(2, "0")}</strong>
                  <small>{index + 1} 键 · {item.name}</small>
                </button>
              );
            })}
          </div>
          {picked && (
            <div className="drill-result" role="status" ref={resultRef}>
              <strong>{picked === card.caseId ? "认对了。" : "这次不是。"}</strong>
              <p>{answer.recognition}</p>
              <p>{aufLabel(card.turns as QuarterTurns)}</p>
              <div className="drill-actions">
                <button className="cd-play" onClick={onWatch}>看机械指法</button>
                <button className="cd-tool" onClick={onNext}>下一题</button>
              </div>
            </div>
          )}
        </>
      )}
      <p className="drill-score">本轮 {sessionSeen} 题 · 对 {sessionCorrect} · 刚错过 {dueWeak}{note ? ` · ${note}` : ""}</p>
      {!picked && card && <p className="drill-keys">键盘 1 到 4 作答，答完后按回车看下一题。</p>}
    </section>
  );
}
