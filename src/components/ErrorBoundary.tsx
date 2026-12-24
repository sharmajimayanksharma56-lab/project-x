import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('PROJECT X-CORE crashed:', error, info);
  }

  handleRetry = () => {
    this.setState({ error: null });
    window.location.reload();
  };

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen flex items-center justify-center px-4 bg-navy-950">
          <div className="x-panel x-panel-glow max-w-md w-full p-6 text-center">
            <div className="flex justify-center mb-4">
              <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-400/40">
                <AlertTriangle className="w-7 h-7 text-rose-300" />
              </div>
            </div>
            <h1 className="font-orbitron tracking-widest text-rose-300 text-lg mb-2">
              SYSTEM ERROR
            </h1>
            <p className="text-cyan-300 text-sm mb-1">
              PROJECT X-CORE could not start.
            </p>
            <p className="text-cyan-600 text-xs mb-5 break-words">
              {this.state.error.message || String(this.state.error)}
            </p>
            <button onClick={this.handleRetry} className="x-btn x-btn-primary flex items-center justify-center gap-2 w-full">
              <RefreshCw className="w-4 h-4" /> Retry
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
