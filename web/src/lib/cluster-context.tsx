// Selected cluster for the web app: ?cluster=mainnet-beta|devnet in the URL, remembered in localStorage.
// Devnet is the default so the judged demo opens exactly as before.
import { createContext, useContext } from "react";
import { Connection } from "@solana/web3.js";
import { CLUSTERS, isCluster, type ClusterConfig, type ClusterName } from "./clusters";
import { Pod } from "./pod";

/** RPC for the browser: mainnet can be pointed at a provider with VITE_MAINNET_RPC_URL at build time. */
export function webRpc(name: ClusterName): string {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
  if (name === "mainnet-beta") return env.VITE_MAINNET_RPC_URL || CLUSTERS["mainnet-beta"].publicRpc;
  return env.VITE_DEVNET_RPC_URL || CLUSTERS.devnet.publicRpc;
}

export function initialCluster(): ClusterName {
  const q = new URLSearchParams(location.search).get("cluster");
  if (isCluster(q)) return q;
  const saved = localStorage.getItem("pod-cluster");
  return isCluster(saved) ? saved : "devnet";
}

export function rememberCluster(name: ClusterName) {
  localStorage.setItem("pod-cluster", name);
  const u = new URL(location.href);
  if (name === "devnet") u.searchParams.delete("cluster");
  else u.searchParams.set("cluster", name);
  history.replaceState(null, "", u);
}

export interface ClusterState {
  name: ClusterName;
  cfg: ClusterConfig;
  pod: Pod;
  setCluster: (n: ClusterName) => void;
}

const pods: Record<ClusterName, Pod> = { devnet: new Pod(CLUSTERS.devnet), "mainnet-beta": new Pod(CLUSTERS["mainnet-beta"]) };
const conns: Partial<Record<ClusterName, Connection>> = {};

export function podFor(name: ClusterName): Pod {
  return pods[name];
}
/** One read connection per cluster (devnet results stay readable while mainnet is selected). */
export function connFor(name: ClusterName): Connection {
  return (conns[name] ??= new Connection(webRpc(name), "confirmed"));
}

export const ClusterContext = createContext<ClusterState>({
  name: "devnet",
  cfg: CLUSTERS.devnet,
  pod: pods.devnet,
  setCluster: () => {},
});

export const useCluster = () => useContext(ClusterContext);
