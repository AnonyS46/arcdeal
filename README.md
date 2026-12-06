<img src="web/public/logo.svg" width="56" height="56" alt="ArcDeal logo">

# ArcDeal — Escrow theo milestone trên Arc

dApp escrow cho freelancer/dịch vụ: client khoá USDC hoặc EURC vào hợp đồng, freelancer giao từng milestone, tiền được giải ngân theo từng mốc. Có trọng tài xử lý tranh chấp. Lý do chọn ý tưởng này nằm trong [ARC_DAPP_SURVEY.md](ARC_DAPP_SURVEY.md).

## Cấu trúc

```
contracts/   Hardhat 3 + viem: ArcEscrow.sol, MockStablecoin.sol, test, script deploy
web/         Next.js 16 + wagmi + RainbowKit: giao diện dApp
```

- `contracts/contracts/ArcEscrow.sol`: tạo deal (nạp đủ tiền ngay), freelancer chấp nhận hoặc từ chối, nộp milestone, client duyệt hoặc yêu cầu sửa. Freelancer tự rút tiền nếu client không phản hồi hết thời gian review. Freelancer có thể hoàn tiền cho client. Mỗi bên đều có thể mở tranh chấp, trọng tài chia tỉ lệ (0–100%). Phí nền tảng tối đa 10%, được chốt lúc tạo deal.
- `scripts/deploy.ts`: trên Arc dùng USDC/EURC chính thức, trên local thì deploy token giả. Script ghi địa chỉ vào `web/src/config/deployments.json`.
- Web có các trang:
  - Dashboard: tab Client, Freelancer, Arbiter.
  - Tạo deal: approve rồi createDeal.
  - Chi tiết deal: mọi hành động, kèm lịch sử event on-chain.

## Chạy local (không cần ví)

```bash
cd contracts && npm install && npm test
```

```bash
cd contracts && npx hardhat node
```

Ở terminal khác:

```bash
cd contracts && npm run deploy:local
```

```bash
cd web && npm install && NEXT_PUBLIC_NETWORK=local npm run dev
```

Mở http://localhost:3000. Thanh "Dev accounts" cho phép đổi qua lại giữa Arbiter, Client và Freelancer, đều là tài khoản có sẵn của Hardhat và mỗi tài khoản có 100.000 USDC/EURC giả. Nhờ đó bạn thử được toàn bộ luồng mà không cần MetaMask.

## Deploy lên Arc Testnet

1. Tạo một ví **mới, chỉ dùng để test**, rồi lấy USDC test (dùng làm gas) ở https://faucet.circle.com, chọn mạng Arc Testnet.
2. Cấu hình key bằng một trong hai cách sau:
   - Cách nên dùng là keystore mã hoá:
     ```bash
     cd contracts && npx hardhat keystore set ARC_DEPLOYER_PRIVATE_KEY
     ```
   - Hoặc chép `contracts/.env.example` thành `.env` rồi điền vào (đừng commit file này).
3. Tuỳ chọn: đặt `FEE_BPS`, `FEE_RECIPIENT`, `ARBITER`. Nếu bỏ trống thì mặc định là 1% phí, và cả hai vai trò còn lại đều là ví deployer.
4. Deploy:
   ```bash
   cd contracts && npm run deploy:arcTestnet
   ```
   Script tự ghi địa chỉ contract vào `web/src/config/deployments.json` (key `5042002`).
5. Chạy web với testnet (đây là mặc định):
   ```bash
   cd web && npm run dev
   ```

Muốn kết nối MetaMask hoặc Rabby: RainbowKit sẽ tự thêm mạng Arc Testnet (chainId `5042002`, RPC `https://rpc.testnet.arc.io`). Client cần có USDC/EURC test trên Arc để tạo deal.

## Biến môi trường của web

| Biến | Giá trị | Ghi chú |
|---|---|---|
| `NEXT_PUBLIC_NETWORK` | `arcTestnet` (mặc định), `local`, `arcMainnet` | Chọn chain và địa chỉ contract |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | tuỳ chọn | Bật thêm WalletConnect và ví di động. Nếu không có thì chỉ dùng ví trình duyệt |

## Lưu ý về Arc

- Gas trả bằng USDC. USDC dạng ERC-20 (`0x3600…0000`) có 6 decimals, còn số dư native có 18 decimals.
- Contract chỉ nhận token nằm trong allowlist (USDC, EURC). Owner có thể thêm token bằng `setTokenAllowed`.
- Trước khi lên mainnet cần audit. Trọng tài hiện là một địa chỉ đơn lẻ, nên cân nhắc dùng multisig.

## Kiểm tra đã chạy

- 11 test contract đều pass.
- `next build`, `tsc` và `eslint` đều sạch.
- Đã test end-to-end trên trình duyệt với chain local:
  1. Tạo deal 100 + 300 USDC.
  2. Freelancer chấp nhận deal, nộp milestone 1, client duyệt.
  3. Client mở tranh chấp ở milestone 2, trọng tài chia 60%.
  4. Deal chuyển sang Completed và escrow còn 0.
