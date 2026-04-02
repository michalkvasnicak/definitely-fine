import { CounterDemo } from "./counter-demo";

export default function HomePage(): React.JSX.Element {
  return (
    <main
      style={{
        display: "grid",
        minHeight: "100vh",
        padding: 32,
        placeItems: "center",
      }}
    >
      <CounterDemo />
    </main>
  );
}
