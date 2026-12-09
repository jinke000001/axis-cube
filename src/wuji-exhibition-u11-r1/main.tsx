import { createRoot } from "react-dom/client";
import { Component, type PropsWithChildren } from "react";
import ExhibitionApp from "./ExhibitionApp";

class RecoveryBoundary extends Component<
  PropsWithChildren,
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <main className="u11-recovery-screen">
        <span className="u11-kicker">AXIS / RECOVERY</span>
        <h1>展台需要重新载入</h1>
        <p>原有个人记录已安全保留，点击下方按钮恢复界面。</p>
        <button
          type="button"
          className="lg-metal-btn"
          onClick={() => location.reload()}
        >
          重新载入展台
        </button>
      </main>
    ) : (
      this.props.children
    );
  }
}

createRoot(document.getElementById("root")!).render(
  <RecoveryBoundary>
    <ExhibitionApp />
  </RecoveryBoundary>,
);
