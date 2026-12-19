import "./App.css";

export default function App() {
  const apiUrl = import.meta.env.VITE_API_URL ?? "http://localhost:4000";

  return (
    <main className="shell">
      <section className="statusCard" aria-labelledby="platform-title">
        <p className="eyebrow">Foundation milestone</p>
        <h1 id="platform-title">Logistics Marketplace</h1>
        <p>
          Connecting cargo owners with verified transporters across Kenya.
        </p>
        <a className="action" href={`${apiUrl}/health`}>
          Check API status
        </a>
      </section>
    </main>
  );
}
