# Khảo sát hệ sinh thái dApp trên Arc (12/2026)

## 1. Bối cảnh Arc
- L1 của Circle, tương thích EVM (baseline Osaka, có EIP-7702). **Gas trả bằng USDC**, finality tất định < 1 giây.
- Mainnet ra mắt 16/09/2026 — Chain ID `5042`, RPC `https://rpc.mainnet.arc.io`, explorer `explorer.arc.io`.
- Testnet — Chain ID `5042002`, RPC `https://rpc.testnet.arc.io`, explorer `explorer.testnet.arc.io`, USDC test lấy ở `faucet.circle.com`.
- Khác biệt EVM cần nhớ khi viết contract:
  - USDC có 2 giao diện chung 1 số dư: native (18 decimals) và ERC-20 (6 decimals). Không tạo pool native-USDC vs ERC20-USDC.
  - `PREVRANDAO` luôn = 0 → không có randomness on-chain, phải dùng oracle/VRF.
  - Gửi value tới địa chỉ 0 / contract đã self-destruct bị revert; có blocklist ở runtime.
  - Không hỗ trợ blob tx. Dùng `arc-anvil` (Arc Foundry) để test local thay cho anvil thường.
- Chuẩn riêng cho agent: ERC-8004 (danh tính/uy tín agent), ERC-8183 (job + escrow USDC).
- Bộ công cụ Circle: App Kit (send/bridge/swap/earn/borrow/unified balance), Gateway, CCTP V2, Circle Wallets (dev-controlled, user-controlled, modular), Nanopayments + x402, StableFX.

## 2. Các dự án đang có (theo builtonarc.app: ~179 dự án; 121 live, 5 testnet, 52 announced)

| Mảng | Tên tiêu biểu | Mức độ |
|---|---|---|
| DEX / AMM | Aerodrome, Uniswap, Curve, Lunex (StableSwap USDC/EURC), XyloNet, TowerExchange | Đông |
| Launchpad / meme / NFT | ARCLaunch, AstraPump, 5042.fun, ubi.fun, ArcPunks, Orixa… | Rất đông, nhiều bản sao |
| Payments (tổ chức) | Rain, Thunes, Wirex, Brex, dLocal, nhiều fintech grantee | Đông nhưng phần lớn là B2B, không phải dApp mở |
| Ví / Infra | MetaMask, Binance Wallet, Alchemy, Across, Chainlink, Ormi | Đông |
| Lending | Aave (live), Morpho, Maple | Mỏng, chưa có protocol native |
| FX | ViFi Labs (testnet), arctan(x) (hackathon) | Mỏng dù Arc quảng bá FX |
| RWA / yield | AllUnity (EURAU), ArcTreasury (chưa xác minh) | Mỏng |
| Privacy | Hinkal (testnet) | Mỏng |
| Social | PayX (tip trên X, của XyloNet) | Gần như trống |
| Prediction market | — (chỉ có sample app của Circle) | **Trống** |
| Perps / derivatives | — | **Trống** |
| Agent / AI dApp | Versus (hackathon), sample arc-escrow, arc-nanopayments | **Gần như trống** |
| Gaming | ArcWorld (testnet) | Gần như trống |

## 3. Bài học từ HackMoney 2026 (155 bài nộp trên Arc)
- Giải thắng: **arctan(x)** (FX DEX đa chuỗi), **Text-to-Chain** (DeFi qua SMS), **ArcFlow** (treasury tự trả lương), **Versus** (agent tạo video, người xem trả theo giây).
- Ban giám khảo chấm: chất lượng kỹ thuật, tính hữu dụng, mức tích hợp công cụ Circle.
- Xu hướng thắng: người dùng không thấy gas/blockchain (đăng nhập email), cross-chain là mặc định (Gateway/CCTP), **dựng lại quy trình tài chính quen thuộc** (escrow theo milestone, trả lương freelancer, BNPL) thay vì phát minh primitive mới.

## 4. Circle muốn tài trợ gì (Arc Builders Fund)
Perps/AMM/CLOB/**prediction market**, RWA & tín dụng, FX on-chain, **agentic commerce**, IoT/compute trả phí bằng USDC. Ưu tiên sản phẩm *cần* các tính năng riêng của Arc (finality, phí ổn định, FX, privacy).

## 5. Khoảng trống → ý tưởng dApp

| # | Ý tưởng | Vì sao hợp | Độ khó |
|---|---|---|---|
| A | **Escrow theo milestone** (freelancer/dịch vụ), có thể dùng ERC-8183 | Đúng xu hướng giải thắng, ít đối thủ, dùng USDC + EURC | Trung bình |
| B | **Prediction market** bằng USDC | Mảng trống, nằm trong danh sách Circle tài trợ | Cao (oracle, AMM) |
| C | **Trả lương / payment streaming** USDC-EURC, chi trả hàng loạt | Payroll được nhắc nhiều, chưa có dApp mở | Trung bình |
| D | **Chợ việc cho AI agent** (ERC-8004 + ERC-8183 + x402) | Arc đẩy mạnh, gần như chưa ai làm | Cao |

## Nguồn
- https://builtonarc.app/ , /announced , /testnet
- https://www.arc.io/blog/meet-the-arc-track-winners-from-the-hackmoney-2026-hackathon-and-what-we-learned
- https://www.arc.io/blog/how-xylonet-is-building-stablecoin-defi-and-social-tipping-on-arc
- https://www.circle.com/blog/introducing-the-arc-builders-fund
- https://www.coinlive.com/news/what-projects-are-included-in-the-arc-mainnet-ecosystem
- Arc Docs: /build, /build/agentic-economy, /build/stablecoin-fx, /build/prediction-markets, /build/evm-differences, /arc/references/connect-to-arc
