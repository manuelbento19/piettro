import { AppProvider } from "@/providers";
import { AppShell } from "@/components/layouts/shell";

function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}

export default App;
