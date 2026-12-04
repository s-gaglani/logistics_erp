import { Suspense } from "react";

export const dynamic = "force-dynamic";

type Connectivity = {
  api: "Available" | "Unavailable";
  database: "Available" | "Unavailable" | "Unknown";
};

async function readConnectivity(): Promise<Connectivity> {
  try {
    const origin = process.env.DJANGO_API_ORIGIN ?? "http://127.0.0.1:8000";
    const response = await fetch(new URL("/health/", origin), {
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    const result: unknown = await response.json();

    if (typeof result === "object" && result && "database" in result) {
      if (response.ok && result.database === "available") {
        return { api: "Available", database: "Available" };
      }

      if (response.status === 503 && result.database === "unavailable") {
        return { api: "Available", database: "Unavailable" };
      }
    }
  } catch {
    // Connectivity failures appear as status instead of exposing server errors.
  }

  return { api: "Unavailable", database: "Unknown" };
}

function StatusRows({
  api,
  database,
}: Connectivity | { api: "Checking…"; database: "Checking…" }) {
  return (
    <dl className="status-rows">
      <div>
        <dt>Django API</dt>
        <dd data-status={api}>{api}</dd>
      </div>
      <div>
        <dt>PostgreSQL</dt>
        <dd data-status={database}>{database}</dd>
      </div>
    </dl>
  );
}

async function ConnectivityStatus() {
  return <StatusRows {...(await readConnectivity())} />;
}

export default function Home() {
  return (
    <main className="page">
      <h1>Development status</h1>
      <p>Check connectivity between the web app, API and database.</p>
      <section className="status-panel" aria-labelledby="connectivity-heading">
        <h2 id="connectivity-heading">Local services</h2>
        <div aria-live="polite">
          <Suspense fallback={<StatusRows api="Checking…" database="Checking…" />}>
            <ConnectivityStatus />
          </Suspense>
        </div>
      </section>
    </main>
  );
}
