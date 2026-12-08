<img src="web/public/logo.svg" width="56" height="56" alt="ArcDeal logo">

# ArcDeal — Escrow theo milestone trên Arc

dApp escrow cho freelancer/dịch vụ: client khoá USDC hoặc EURC vào hợp đồng, freelancer giao từng milestone, tiền được trả theo từng mốc. Có trọng tài xử lý tranh chấp. Lý do chọn ý tưởng này nằm trong [ARC_DAPP_SURVEY.md](ARC_DAPP_SURVEY.md).

## Cấu trúc

```
contracts/   Hardhat 3 + viem: ArcEscrow.sol, MockStablecoin.sol, test, script deploy
web/         Next.js 16 + wagmi + RainbowKit: giao diện dApp
```

- `contracts/contracts/ArcEscrow.sol`: toàn bộ luật giữ và trả tiền, xem mục dưới.
- `contracts/contracts/ArcProfiles.sol`: mỗi ví tự viết hồ sơ của mình (tên, tiêu đề, giới thiệu, kỹ năng, liên hệ). Không đụng tới tiền.
- `contracts/contracts/ArcReviews.sol`: khi một deal đã xong, khách hàng và freelancer chấm nhau 1–5 sao kèm nhận xét, mỗi bên một lần. Hợp đồng đọc trạng thái deal từ ArcEscrow, nên chỉ người trong deal đã xong mới đánh giá được.
- `contracts/scripts/deploy.ts`: trên Arc dùng USDC/EURC chính thức, trên local thì deploy token giả. Script ghi địa chỉ vào `web/src/config/deployments.json`.
- `web/`: giao diện, đọc thẳng từ hợp đồng, không có máy chủ riêng.

## Luật của hợp đồng

Hợp đồng giữ tiền và áp cùng một bộ luật cho cả hai bên.

**Tạo deal**

- Client nạp đủ toàn bộ ngân sách ngay khi tạo deal, chia thành tối đa 20 milestone.
- Có hai cách: chỉ định sẵn một freelancer, hoặc đăng job mở để freelancer gửi thư ứng tuyển (tối đa 100 thư) rồi client thuê một người.
- Mỗi deal đặt hai khoảng thời gian: hạn giao bài (5 phút đến 365 ngày) và thời gian xem xét (5 phút đến 30 ngày). Hạn giao tính từ lúc freelancer nhận việc hoặc được thuê.
- Trước khi freelancer nhận việc, client huỷ được và nhận lại toàn bộ tiền. Freelancer cũng có thể từ chối.

**Giao bài và trả tiền**

- Freelancer nộp từng milestone kèm đường link tới sản phẩm.
- Client duyệt để trả tiền, hoặc yêu cầu sửa. Mỗi milestone được yêu cầu sửa tối đa 3 lần, và chỉ trong thời gian xem xét.
- Hết thời gian xem xét mà client im lặng, freelancer tự nhận tiền milestone đó.
- Quá hạn giao mà milestone chưa được nộp, client tự lấy lại tiền của milestone đó. Freelancer vẫn nộp muộn được cho đến khi client lấy lại tiền. Sau mỗi lần bị yêu cầu sửa, freelancer luôn còn ít nhất một khoảng bằng thời gian xem xét để làm lại.
- Freelancer có thể trả lại tiền một milestone cho client bất cứ lúc nào.

**Tranh chấp**

- Freelancer mở tranh chấp được trên mọi milestone chưa thanh toán. Client mở được cho đến khi hết thời gian xem xét của milestone đó.
- Trọng tài chia tiền theo tỉ lệ 0–100%. Trọng tài có 14 ngày. Quá hạn mà chưa xử thì một trong hai bên có thể chia đôi milestone, và trọng tài vẫn xử được cho đến khi có người chia.
- Trong lúc tranh chấp, client có thể trả đủ hoặc freelancer có thể trả lại tiền để kết thúc mà không cần trọng tài.
- Một deal chỉ dùng được trọng tài mặc định hoặc trọng tài đã được owner duyệt (`setArbiterAllowed`).

**Giữ tiền an toàn**

- Nếu token từ chối chuyển tiền cho một ví (ví dụ ví bị bên phát hành token chặn), lệnh trả tiền vẫn thành công. Phần tiền đó được hợp đồng giữ hộ dưới tên ví nhận, và ví đó tự rút sau bằng `withdraw`. Nhờ vậy một ví bị chặn không làm kẹt tiền của bên còn lại.
- Phí nền tảng tối đa 10%, trừ vào phần freelancer nhận. Tiền trả lại cho client không bị tính phí.
- Phí được chuyển thẳng vào ví nhận phí ngay trong lệnh trả tiền, nên ví đó không phải rút gì. Chỉ khi token từ chối chuyển (như ở trên) thì khoản phí mới được giữ hộ.
- Mức phí và trọng tài được chốt lúc tạo deal, đổi sau đó không ảnh hưởng deal cũ. Ví nhận phí thì không chốt theo deal: owner đổi bằng `setFeeRecipient` là có hiệu lực từ lần trả tiền kế tiếp, kể cả với deal cũ.
- Owner có thể tạm dừng (`pause`). Việc này chỉ chặn tạo deal mới, nhận việc, gửi thư ứng tuyển và thuê người. Mọi đường lấy tiền ra vẫn chạy.
- Quyền owner chuyển theo hai bước (`transferOwnership` rồi `acceptOwnership`) và không thể từ bỏ.
- Mỗi đoạn chữ lưu cùng deal (tiêu đề, mô tả, link, lý do) dài tối đa 4.000 byte.

## Giao diện web

- Trang chủ `/`: luôn là trang giới thiệu, kể cả khi đã nối ví (lúc đó có thêm link "Your deals").
- `/deals`: danh sách deal của ví đang nối, với bốn tab: "I'm paying", "I'm getting paid", "My proposals", "I'm arbiter". Chưa nối ví thì trang mời nối ví.
- `/jobs` (Find work): các job mở đã khoá đủ tiền. Ô tìm kiếm theo tiêu đề, mô tả và kỹ năng. Cột lọc bên trái: loại tiền, danh mục, cấp độ kinh nghiệm, ngân sách, thời gian đăng (24 giờ, 3 ngày, 7 ngày, 30 ngày), thời hạn giao và số đề xuất, mỗi lựa chọn có số job khớp. Bấm vào một kỹ năng trong job để lọc theo kỹ năng đó. Sắp xếp: mới nhất, ngân sách cao nhất, thấp nhất, ít đề xuất nhất. Freelancer gửi thư ứng tuyển ở trang của từng job.
- Mỗi deal lưu on-chain danh mục (12 loại), cấp độ (Entry, Intermediate, Expert) và tối đa 10 kỹ năng. Thứ tự danh mục ở `web/src/lib/listing.ts` khớp với số lưu trong hợp đồng, không được đổi.
- Nút EN/VI trên thanh đầu trang đổi ngôn ngữ toàn bộ web, kể cả cửa sổ chọn ví. Lựa chọn được lưu trong trình duyệt; lần đầu thì theo ngôn ngữ của trình duyệt.
- `/deals/new`: tạo deal qua hai lần xác nhận trong ví: cho phép hợp đồng chuyển token, rồi khoá tiền và tạo deal.
- `/deals/[id]`: tấm séc của deal, từng milestone với hạn giao, thời gian xem xét, số lần đã yêu cầu sửa và tranh chấp, các nút hành động theo vai của ví đang nối, và lịch sử event on-chain.
- `/u/[địa chỉ ví]`: hồ sơ của một ví. Gồm tên, tiêu đề, giới thiệu, kỹ năng, liên hệ, điểm trung bình, các đánh giá đã nhận, và lịch sử làm việc đếm từ hợp đồng ký quỹ (job đã xong, đang làm, đã nhận sau phí, deal đã đăng, đã trả). Chủ ví sửa hồ sơ ngay trên trang. Tên trong hồ sơ hiện cạnh địa chỉ ở đề xuất và trang deal, kèm số sao.
- Deal đã xong có mục "Reviews" để mỗi bên chấm bên kia.
- Chuông thông báo trên thanh đầu trang (khi đã nối ví): đề xuất mới, được thuê, mốc được nộp, yêu cầu sửa, đã nhận tiền, tranh chấp, deal xong, đánh giá mới. Danh sách dựng lại từ event on-chain mỗi 20 giây khi trang đang mở, không có server và không gửi email. Mục nào còn việc phải làm thì có nhãn "To do", làm xong thì nhãn tự mất. Lần cuối đã xem được nhớ trong trình duyệt.
- Trên mọi trang: nếu hợp đồng đang giữ hộ tiền cho ví đang nối thì có khung báo số tiền kèm nút rút.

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

Mở http://localhost:3000. Thanh "Demo accounts" cho phép đổi qua lại giữa Arbiter / owner, Client, Freelancer và Freelancer 2. Đây là các tài khoản có sẵn của Hardhat, mỗi tài khoản có 100.000 USDC/EURC giả, nên bạn thử được toàn bộ luồng mà không cần MetaMask.

Mỗi lần tắt `hardhat node` là chuỗi local mất hết dữ liệu: bật lại thì chạy lại `npm run deploy:local`.

Muốn xem Find work có nhiều job, dùng chuỗi demo (đồng hồ lùi 40 ngày) rồi cho một ví Client đăng 16 job ở nhiều danh mục và nhiều thời điểm khác nhau, kèm vài đề xuất. Seed cũng tạo hồ sơ cho ba tài khoản demo, cho hai job chạy hết và đánh giá, và để một mốc đã nộp chờ Client duyệt, nên hồ sơ, đánh giá và thông báo đều có dữ liệu:

```bash
cd contracts && npm run node:demo
```

Ở terminal khác:

```bash
cd contracts && npm run deploy:local && npm run seed:demo
```

Token giả có hàm `setBlocked(address, bool)` ai cũng gọi được, dùng để thử trường hợp ví nhận bị chặn và tiền được giữ hộ.

## Deploy lên Arc Testnet

1. Tạo một ví **mới, chỉ dùng để test**, rồi lấy USDC test (dùng làm gas) ở https://faucet.circle.com, chọn mạng Arc Testnet.
2. Cấu hình key bằng một trong hai cách sau:
   - Cách nên dùng là keystore mã hoá:
     ```bash
     cd contracts && npx hardhat keystore set ARC_DEPLOYER_PRIVATE_KEY
     ```
     Lần đầu lệnh này bảo bạn đặt mật khẩu cho keystore, rồi mới hỏi khoá.
   - Hoặc chép `contracts/.env.example` thành `.env` rồi điền vào (đừng commit file này). Hardhat không tự đọc file `.env`, nên phải nạp nó vào shell trước khi deploy:
     ```bash
     cd contracts && set -a && source .env && set +a
     ```
3. Tuỳ chọn: đặt `FEE_BPS`, `FEE_RECIPIENT`, `ARBITER`. Nếu bỏ trống thì phí là 1%, còn ví nhận phí và trọng tài mặc định đều là ví deployer. Trên testnet script chỉ cảnh báo việc trọng tài trùng ví deployer. Trên mainnet script **từ chối deploy** trong trường hợp đó: hãy đặt `ARBITER` là một địa chỉ trung lập riêng.
4. Deploy:
   ```bash
   cd contracts && npm run deploy:arcTestnet
   ```
   Nếu dùng keystore, lệnh này hỏi mật khẩu keystore, nên phải chạy trong terminal có người gõ. RPC của testnet đã có sẵn giá trị mặc định (`https://rpc.blockdaemon.testnet.arc.io`; `rpc.testnet.arc.io` không còn nhận giao dịch), muốn đổi thì đặt `ARC_TESTNET_RPC_URL`. Script tự ghi địa chỉ contract vào `web/src/config/deployments.json` (key `5042002`).
   Lệnh này deploy cả ArcEscrow, ArcProfiles và ArcReviews. Nếu ArcEscrow đã có sẵn trên testnet và chỉ cần thêm hồ sơ và đánh giá (giữ nguyên các deal), chạy:
   ```bash
   cd contracts && npm run deploy-social:arcTestnet
   ```
   Script đọc địa chỉ ArcEscrow trong `deployments.json` rồi ghi thêm hai địa chỉ mới vào đó. Khi một mạng chưa có hai hợp đồng này, web vẫn chạy và chỉ ẩn phần hồ sơ, đánh giá.

   Muốn bảng việc trên testnet có sẵn job mẫu: dùng một ví khác ví deployer (deployer là người phân xử mặc định, hợp đồng không cho người phân xử tự đăng job). Lấy USDC test cho ví đó ở `faucet.circle.com`, lưu khoá vào keystore rồi chạy:
   ```bash
   cd contracts && npx hardhat keystore set ARC_SEED_CLIENT_PRIVATE_KEY
   npm run seed:arcTestnet
   ```
   Ví đó đăng 16 job mẫu (trong `scripts/demo-jobs.mjs`) dưới hồ sơ "Hanoi Bean Co.". Ngân sách mỗi job bị khoá trong escrow nên được thu nhỏ cho vừa số dư (giữ lại khoảng 0,15 USDC mỗi giao dịch để trả gas, vì trên Arc gas cũng trả bằng USDC). Job nào ví đã đăng thì bỏ qua, nên nạp thêm rồi chạy lại cũng không bị trùng.
5. Chạy web với testnet (đây là mặc định):
   ```bash
   cd web && npm run dev
   ```

Muốn kết nối MetaMask hoặc Rabby: RainbowKit sẽ tự thêm mạng Arc Testnet (chainId `5042002`, RPC `https://rpc.blockdaemon.testnet.arc.io`). Client cần có USDC/EURC test trên Arc để tạo deal.

**Nên thử trên testnet: ví bị chặn.** Arc Testnet có sẵn một địa chỉ bị chặn để thử, `0x70997970C51812dc3A010C7d01b50e0d17dc79C8` ([tài liệu Arc](https://docs.arc.io/arc/references/contract-addresses#test-addresses-for-restricted-transfer-behavior)). Việc này cần một bản deploy riêng chỉ để thử, làm trước bản dùng thật:

```bash
cd contracts && FEE_RECIPIENT=0x70997970C51812dc3A010C7d01b50e0d17dc79C8 npm run deploy:arcTestnet
```

Rồi chạy một deal nhỏ tới lúc client duyệt milestone. Kết quả đúng: lệnh duyệt thành công, freelancer nhận đủ phần của mình, còn khoản phí nằm lại trong hợp đồng dưới tên địa chỉ kia (event `PaymentHeld`, đọc bằng `owed(token, address)`). Xong thì deploy bản dùng thật như bước 4. Script ghi đè địa chỉ trong `deployments.json`, nên web chuyển sang bản mới.

Đừng dùng địa chỉ bị chặn làm ví nhận phí của bản dùng thật: phí gửi tới đó sẽ nằm kẹt trong hợp đồng, không rút ra được.

## Biến môi trường của web

| Biến | Giá trị | Ghi chú |
|---|---|---|
| `NEXT_PUBLIC_NETWORK` | `arcTestnet` (mặc định), `local`, `arcMainnet` | Chọn chain và địa chỉ contract |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | tuỳ chọn | Bật thêm WalletConnect và ví di động. Nếu không có thì chỉ dùng ví trình duyệt |

## Lưu ý về Arc

- Gas trả bằng USDC. USDC dạng ERC-20 (`0x3600…0000`) có 6 decimals, còn số dư native có 18 decimals.
- Arc chặn chuyển USDC tới hoặc từ địa chỉ nằm trong danh sách chặn. Đây là lý do hợp đồng giữ hộ tiền thay vì để cả lệnh trả tiền thất bại.
- Contract chỉ nhận token nằm trong allowlist (USDC, EURC). Owner có thể thêm token bằng `setTokenAllowed`.

## Trước khi chạy tiền thật

- Hợp đồng **chưa được audit**.
- Chuyển quyền owner sang một multisig: ví deployer gọi `transferOwnership(<multisig>)`, rồi multisig gọi `acceptOwnership()`.
- Ví nhận phí nên là ví bạn giữ kỹ (ví cứng hoặc multisig), không phải ví deploy có khoá nằm trên máy. Đặt `FEE_RECIPIENT` lúc deploy, hoặc đổi sau bằng `setFeeRecipient`.
- Trọng tài nên là một bên trung lập, tách khỏi owner. Hiện trọng tài của mỗi deal là một địa chỉ, chưa có hội đồng nhiều người, chưa có chỗ nộp bằng chứng hay kháng nghị.
- Các giới hạn đã biết:
  - Mở tranh chấp không bắt buộc ghi lý do. Nếu trọng tài im lặng đủ 14 ngày thì cả tranh chấp vô cớ cũng kết thúc bằng chia đôi.
  - Ví bị chặn vĩnh viễn không đổi được địa chỉ nhận cho khoản đang được giữ hộ.
  - Token gửi nhầm thẳng vào hợp đồng (không qua deal) không lấy lại được.
  - Job mở chỉ có giới hạn 100 thư ứng tuyển, chưa có cách chống spam nào khác.

## Kiểm tra đã chạy

- 35 test contract đều pass (`cd contracts && npm test`).
- `next build`, `tsc` và `eslint` đều sạch.
- Script deploy đã chạy trên chain Hardhat với thiết lập để trống (như khi nạp `.env`), thiết lập sai (dừng và báo lý do) và ví nhận phí riêng.
- Đã thử trên trình duyệt với chain local:
  1. Tạo deal từ form, freelancer nhận việc, nộp bài, client duyệt.
  2. Client yêu cầu sửa tới giới hạn 3 lần, sau đó chỉ còn duyệt hoặc tranh chấp.
  3. Hết thời gian xem xét, freelancer tự nhận tiền.
  4. Quá hạn giao, client lấy lại tiền milestone chưa nộp.
  5. Trọng tài chia một tranh chấp. Một tranh chấp khác quá 14 ngày được chia đôi.
  6. Client thuê freelancer từ một job mở có hai thư ứng tuyển.
  7. Ví freelancer bị chặn: lệnh trả tiền vẫn thành công và tiền được giữ hộ, rút khi còn bị chặn thì được báo lý do, gỡ chặn thì rút được.
- Chưa deploy lên Arc Testnet, nên phần thử ví bị chặn với USDC thật của Arc chưa chạy.
