import { AppProvider } from "@/providers";
import { AppRouterProvider } from "@/providers/router";

function App() {
  return (
    <AppProvider>
      <AppRouterProvider />
    </AppProvider>
  );
}

export default App;
