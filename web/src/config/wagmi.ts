import { connectorsForWallets, type WalletList } from "@rainbow-me/rainbowkit";
import {
  argentWallet,
  backpackWallet,
  baseAccount,
  binanceWallet,
  bitgetWallet,
  braveWallet,
  bybitWallet,
  coin98Wallet,
  gateWallet,
  imTokenWallet,
  injectedWallet,
  krakenWallet,
  ledgerWallet,
  metaMaskWallet,
  oneKeyWallet,
  okxWallet,
  phantomWallet,
  rabbyWallet,
  rainbowWallet,
  safepalWallet,
  tokenPocketWallet,
  trustWallet,
  uniswapWallet,
  walletConnectWallet,
  zerionWallet,
} from "@rainbow-me/rainbowkit/wallets";
import { createConfig, http } from "wagmi";
import { mock } from "wagmi/connectors";
import { appChain, localChain } from "./chains";

// Phone wallets cannot reach a local Hardhat node, so the WalletConnect relay is only started for Arc.
const projectId = appChain.id === localChain.id ? undefined : process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID;

// Browser extensions (MetaMask, OKX, Rabby, Rainbow, Bitget, ...) connect directly, no project id needed.
// Any other EIP-6963 extension the user has installed is also detected and listed automatically.
// Phone wallets (QR code / deep link) and WalletConnect need NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID
// from https://dashboard.reown.com; without it, only extension wallets are offered.
const wallets: WalletList = projectId
  ? [
      {
        groupName: "Popular",
        wallets: [metaMaskWallet, okxWallet, trustWallet, binanceWallet, bitgetWallet, rabbyWallet, baseAccount, walletConnectWallet],
      },
      {
        // "Popular" and "Other" are RainbowKit's own group names, so its modal translates them.
        groupName: "Other",
        wallets: [
          rainbowWallet,
          phantomWallet,
          bybitWallet,
          coin98Wallet,
          safepalWallet,
          tokenPocketWallet,
          imTokenWallet,
          gateWallet,
          krakenWallet,
          zerionWallet,
          uniswapWallet,
          backpackWallet,
          oneKeyWallet,
          ledgerWallet,
          argentWallet,
          braveWallet,
        ],
      },
    ]
  : // Named wallets fall back to WalletConnect when their extension is missing, which needs a
    // project id. Without one, list only the injected wallet: every installed extension
    // (MetaMask, OKX, Rabby, Rainbow, ...) still appears by name through EIP-6963 discovery.
    [{ groupName: "Browser extension", wallets: [injectedWallet] }];

const connectors = connectorsForWallets(wallets, { appName: "ArcDeal", projectId: projectId ?? "unused" });

// Local demo only: Hardhat's well-known unlocked dev accounts, so the full flow can be
// clicked through in a browser without a wallet extension. Never enabled on Arc.
export const DEV_ACCOUNTS =
  appChain.id === localChain.id
    ? ([
        { label: "Arbiter / owner", address: "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266" },
        { label: "Client", address: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8" },
        { label: "Freelancer", address: "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC" },
        { label: "Freelancer 2", address: "0x90F79bf6EB2c4f870365E785982E1f101E93b906" },
      ] as const)
    : [];

export const wagmiConfig = createConfig({
  chains: [appChain],
  connectors: [...connectors, ...DEV_ACCOUNTS.map((a) => mock({ accounts: [a.address], features: { reconnect: true } }))],
  transports: { [appChain.id]: http() },
  ssr: true,
});

declare module "wagmi" {
  interface Register {
    config: typeof wagmiConfig;
  }
}
