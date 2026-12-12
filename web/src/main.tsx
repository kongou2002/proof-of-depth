import { Buffer } from "buffer";
(globalThis as any).Buffer = Buffer;

import React, { useMemo, useState } from "react";
import ReactDOM from "react-dom/client";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import "@solana/wallet-adapter-react-ui/styles.css";
import "./styles.css";
import App from "./App";
import { CLUSTERS, type ClusterName } from "./lib/clusters";
import { ClusterContext, initialCluster, podFor, rememberCluster, webRpc } from "./lib/cluster-context";

function Root() {
  // Wallet Standard wallets (Phantom, Solflare, Backpack...) register themselves; no adapter list needed.
  const wallets = useMemo(() => [], []);
  const [name, setName] = useState<ClusterName>(initialCluster);
  const cluster = useMemo(
    () => ({
      name,
      cfg: CLUSTERS[name],
      pod: podFor(name),
      setCluster: (n: ClusterName) => {
        rememberCluster(n);
        setName(n);
      },
    }),
    [name],
  );
  return (
    <ClusterContext.Provider value={cluster}>
      <ConnectionProvider endpoint={webRpc(name)}>
        <WalletProvider wallets={wallets} autoConnect>
          <WalletModalProvider>
            <App />
          </WalletModalProvider>
        </WalletProvider>
      </ConnectionProvider>
    </ClusterContext.Provider>
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>,
);
