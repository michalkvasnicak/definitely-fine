"use client";

import { useActionState, useState } from "react";

import { incrementCounterAction } from "./actions";

type CounterResult = {
  activeScenarioId: string | null;
  value: number;
};

const initialCounterResult: CounterResult = {
  activeScenarioId: null,
  value: 0,
};

function isCounterResult(value: unknown): value is CounterResult {
  return (
    typeof value === "object" &&
    value !== null &&
    "value" in value &&
    typeof value.value === "number" &&
    "activeScenarioId" in value &&
    (value.activeScenarioId === null ||
      typeof value.activeScenarioId === "string")
  );
}

export function CounterDemo(): React.JSX.Element {
  const [apiResult, setApiResult] =
    useState<CounterResult>(initialCounterResult);
  const [apiPending, setApiPending] = useState(false);
  const [actionResult, actionFormAction, actionPending] = useActionState(
    incrementCounterAction,
    initialCounterResult,
  );

  async function incrementWithApi(): Promise<void> {
    setApiPending(true);

    try {
      const response = await fetch("/api/counter", {
        method: "POST",
      });
      const payload: unknown = await response.json();

      if (!response.ok || !isCounterResult(payload)) {
        throw new Error("Could not increment the API counter.");
      }

      setApiResult(payload);
    } finally {
      setApiPending(false);
    }
  }

  return (
    <section
      style={{
        display: "grid",
        gap: 24,
        maxWidth: 720,
        width: "100%",
      }}
    >
      <h1 style={{ fontSize: "2rem", margin: 0 }}>Next.js Counter Demo</h1>

      <section
        style={{ border: "1px solid #d4d4d8", borderRadius: 16, padding: 24 }}
      >
        <h2 style={{ marginTop: 0 }}>API route counter</h2>
        <p id="api-count" style={{ fontSize: "2rem", margin: "0 0 16px" }}>
          {apiResult.value}
        </p>
        <button
          disabled={apiPending}
          id="increment-api"
          onClick={incrementWithApi}
          type="button"
        >
          Increment with API route
        </button>
      </section>

      <section
        style={{ border: "1px solid #d4d4d8", borderRadius: 16, padding: 24 }}
      >
        <h2 style={{ marginTop: 0 }}>Server action counter</h2>
        <p id="action-count" style={{ fontSize: "2rem", margin: "0 0 16px" }}>
          {actionResult.value}
        </p>
        <form action={actionFormAction}>
          <button disabled={actionPending} id="increment-action" type="submit">
            Increment with server action
          </button>
        </form>
      </section>
    </section>
  );
}
