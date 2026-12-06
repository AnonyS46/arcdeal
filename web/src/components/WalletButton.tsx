"use client";

import { ConnectButton } from "@rainbow-me/rainbowkit";
import { Icon } from "./Icon";
import { buttonBase, buttonStyles } from "./ui";

/**
 * The wallet control in the app's own button styles. RainbowKit still owns the modal;
 * this only draws the trigger so it matches every other button and never wraps on a phone.
 */
export function WalletButton({ label = "Connect wallet", short, variant = "primary" }: { label?: string; short?: string; variant?: "primary" | "ghost" }) {
  return (
    <ConnectButton.Custom>
      {({ account, chain, mounted, openConnectModal, openAccountModal, openChainModal }) => {
        const ready = mounted;
        if (!ready || !account || !chain) {
          return (
            <button
              type="button"
              onClick={openConnectModal}
              disabled={!ready}
              aria-label={label}
              className={`${buttonBase} ${buttonStyles[variant]} whitespace-nowrap`}
            >
              {short ? (
                <>
                  <span className="sm:hidden">{short}</span>
                  <span className="hidden sm:inline">{label}</span>
                </>
              ) : (
                label
              )}
            </button>
          );
        }
        if (chain.unsupported) {
          return (
            <button type="button" onClick={openChainModal} className={`${buttonBase} ${buttonStyles.danger} whitespace-nowrap`}>
              <Icon name="alert" />
              Wrong network
            </button>
          );
        }
        return (
          <button
            type="button"
            onClick={openAccountModal}
            aria-label={`Wallet ${account.displayName}`}
            className={`${buttonBase} ${buttonStyles.ghost} whitespace-nowrap px-2.5 sm:px-3`}
          >
            <span className="grid h-6 w-6 place-items-center overflow-hidden rounded-full bg-tint" aria-hidden>
              {account.ensAvatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={account.ensAvatar} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="h-2.5 w-2.5 rounded-full bg-green" />
              )}
            </span>
            <span className="figures hidden text-[13px] sm:inline">{account.displayName}</span>
          </button>
        );
      }}
    </ConnectButton.Custom>
  );
}
