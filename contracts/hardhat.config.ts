import hardhatToolboxViemPlugin from "@nomicfoundation/hardhat-toolbox-viem";
import { configVariable, defineConfig } from "hardhat/config";

export default defineConfig({
  plugins: [hardhatToolboxViemPlugin],
  solidity: {
    version: "0.8.34",
    settings: { optimizer: { enabled: true, runs: 200 }, viaIR: true },
  },
  networks: {
    // `npx hardhat node --network demo`: a local chain whose clock starts 40 days back, so
    // demo jobs can be posted at different ages and the job board's "posted" filter has data.
    demo: {
      type: "edr-simulated",
      chainType: "l1",
      initialDate: new Date(Date.now() - 40 * 86_400_000),
    },
    localhost: {
      type: "http",
      chainType: "l1",
      url: "http://127.0.0.1:8545",
    },
    // Arc Testnet — https://docs.arc.io/arc/references/connect-to-arc
    arcTestnet: {
      type: "http",
      chainType: "l1",
      chainId: 5042002,
      // rpc.testnet.arc.io no longer accepts transactions (eth_sendRawTransaction -> "method not supported"),
      // so the default is Blockdaemon's endpoint from https://docs.arc.io/arc/references/rpc-endpoints.
      url: configVariable("ARC_TESTNET_RPC_URL", { default: "https://rpc.blockdaemon.testnet.arc.io" }),
      accounts: [configVariable("ARC_DEPLOYER_PRIVATE_KEY")],
    },
    // Arc Testnet, signing as the demo client that posts sample jobs (scripts/seed-testnet.ts).
    // A separate wallet from the deployer, who is the default arbiter and cannot post jobs.
    arcTestnetClient: {
      type: "http",
      chainType: "l1",
      chainId: 5042002,
      url: configVariable("ARC_TESTNET_RPC_URL", { default: "https://rpc.blockdaemon.testnet.arc.io" }),
      accounts: [configVariable("ARC_SEED_CLIENT_PRIVATE_KEY")],
    },
    // Arc Mainnet — only when you are ready to use real USDC
    arcMainnet: {
      type: "http",
      chainType: "l1",
      chainId: 5042,
      url: configVariable("ARC_MAINNET_RPC_URL"),
      accounts: [configVariable("ARC_DEPLOYER_PRIVATE_KEY")],
    },
  },
});
