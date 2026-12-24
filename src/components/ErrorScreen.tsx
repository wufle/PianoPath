import { Component, type ReactNode } from 'react';

interface Props {
  onHome: () => void;
  children: ReactNode;
}

/** If a screen breaks or can't load (no internet), show a way out instead of a blank page. */
export class ErrorScreen extends Component<Props, { broken: boolean }> {
  state = { broken: false };

  static getDerivedStateFromError() {
    return { broken: true };
  }

  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <div className="error-screen" role="alert">
        <h1>That didn’t open</h1>
        <p>Check the internet, then try again. Your stars are safe.</p>
        <div className="row center">
          <button
            className="btn ghost big"
            onClick={() => {
              this.setState({ broken: false });
              this.props.onHome();
            }}
          >
            Home
          </button>
          <button className="btn primary big" onClick={() => location.reload()} autoFocus>
            Try again
          </button>
        </div>
      </div>
    );
  }
}
