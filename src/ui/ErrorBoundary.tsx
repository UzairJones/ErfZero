// Keeps one failing view from taking the whole window down: the view shows what went wrong, with Undo
// and Try again, and the rest of the app (tabs, menus, saving) keeps working.
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { useStore } from '../state/store';

interface Props {
  /** Shown in the message: "The <what> could not be shown". */
  what: string;
  /** When any of these change (another tab, another project), the view is tried again. */
  resetKeys: unknown[];
  children: ReactNode;
}

interface State { error: Error | null; keys: unknown[] }

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, keys: this.props.resetKeys };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    const changed = props.resetKeys.length !== state.keys.length || props.resetKeys.some((k, i) => k !== state.keys[i]);
    return changed ? { error: null, keys: props.resetKeys } : null;
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.warn(`ErfZero: the ${this.props.what} failed to draw`, error, info.componentStack);
  }

  render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="view-error" role="alert">
        <h3>The {this.props.what} could not be shown</h3>
        <p>Something in this project is not as ErfZero expects: {error.message}</p>
        <p className="muted small">Your project is still open and nothing has been lost. Undo the last change, open another tab, or save and reopen the project.</p>
        <div className="btn-row">
          <button type="button" className="btn small" onClick={() => { useStore.getState().undo(); this.setState({ error: null }); }}>Undo last change</button>
          <button type="button" className="btn small" onClick={() => this.setState({ error: null })}>Try again</button>
        </div>
      </div>
    );
  }
}
