"use client";

import { Component, type ErrorInfo, type ReactNode } from "react";
import Link from "next/link";

type Props = { children: ReactNode };
type State = { error: Error | null };

export class PuckEditorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Puck workspace failed to render", error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <main className="homyz-puck-message" role="alert">
          <div>
            <p className="homyz-puck-eyebrow">Editor recovery</p>
            <h1>The editor could not open this draft</h1>
            <p>The local draft is still in this browser. Reload the workspace or return to the Information area.</p>
            <p className="homyz-puck-error-detail">{this.state.error.message}</p>
            <div className="homyz-puck-message__actions">
              <button type="button" onClick={() => window.location.reload()}>Reload editor</button>
              <Link href="/admin/information">Back to Information</Link>
            </div>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
