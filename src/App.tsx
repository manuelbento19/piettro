import { ModeToggle } from "@/components/theme/mode-toggle";

function App() {
  return (
    <main className="flex h-screen flex-col gap-4 p-8">
      <div className="flex justify-end">
        <ModeToggle />
      </div>
      <h1 className="m-auto text-2xl font-medium">Welcome to Piettro</h1>
    </main>
  );
}

export default App;
