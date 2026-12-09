import { createRoot } from "react-dom/client";
import { Component, type PropsWithChildren } from "react";
import DemonstratorApp from "./ExhibitionApp";
import { curatorCopy } from "./curator-copy";

class RecoveryBoundary extends Component<PropsWithChildren, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <main className="recovery-screen">
        <div className="eyebrow">AXIS / RECOVERY</div>
        <h1>{curatorCopy.recoveryTitle}</h1>
        <p>{curatorCopy.recoveryBody}</p>
        <button className="primary-button" onClick={() => location.reload()}>
          {curatorCopy.recoveryAction}
        </button>
      </main>
    ) : (
      this.props.children
    );
  }
}

createRoot(document.getElementById("root")!).render(
  <RecoveryBoundary>
    <DemonstratorApp />
  </RecoveryBoundary>,
);
