# Wolfari-mobile-new

## Chạy local trên web và Expo Go

Chạy `npm ci` trong thư mục mobile với Node 24.3+ hoặc 26. Khi Gateway đã chạy ở `http://127.0.0.1:3000`, mở hai terminal trong thư mục này.

```powershell
# Terminal 1: cổng API cho web và điện thoại
npm run dev:gateway

# Terminal 2: web, hoặc dùng npm run start:go cho Expo Go
npm run web
```

Để trống `EXPO_PUBLIC_API_URL` khi chạy local. App tự dùng hostname của web hoặc Expo host, cổng `3001`.

Trên điện thoại, dùng Expo Go hỗ trợ SDK 58, kết nối cùng Wi-Fi với máy phát triển và quét mã QR của `npm run start:go`. Chỉ mở cổng phát triển trên mạng tin cậy. Để thử với Gateway đã triển khai, đặt `EXPO_PUBLIC_API_URL=https://wolfari.thepiece.io.vn/api/v1` trong `.env.local` và khởi động lại Metro. Cấu hình này dành cho app native. Web local cần cổng trung gian ở trên để khớp Origin và cookie.

Cổng trung gian chỉ nhận các địa chỉ web local được cho phép và chuyển tiếp `Origin` thành `http://127.0.0.1:5173`, khớp `WEB_ORIGIN` của backend local. Nếu backend dùng giá trị khác, đặt đúng giá trị đó trong terminal 1 trước khi chạy cổng trung gian:

```powershell
$env:WOLFARI_GATEWAY_WEB_ORIGIN = "http://127.0.0.1:5173"
npm run dev:gateway
```

Nếu đăng nhập trả `403 PERMISSION_DENIED`, kiểm tra hai giá trị này có khớp nhau và khởi động lại `dev:gateway` sau khi đổi cấu hình. `WEB_ORIGIN` là địa chỉ web backend cho phép, khác với địa chỉ API ở cổng `3000`.

## Đăng nhập Google

App mở Google trong trình duyệt. Google trả kết quả về trang `/auth/google/callback` của web, rồi trang đó chuyển mã về app qua `wolfarimobile://auth/google`.

1. Đặt `EXPO_PUBLIC_GOOGLE_OAUTH_CLIENT_ID` (Client ID công khai loại Web, trùng với backend) và `EXPO_PUBLIC_GOOGLE_OAUTH_REDIRECT_URI`. Không đưa client secret vào app.
2. `GOOGLE_OAUTH_REDIRECT_URIS` của backend và Google Cloud phải có đúng địa chỉ đó. Bản web ở địa chỉ đó phải có trang callback biết chuyển mã về app.
3. Cài lại app (`npx expo run:android` hoặc EAS build) vì có thêm module native. Expo Go và bản xem trên web không nhận được kết quả từ Google.
## Kiểm thử

- `npm run test:backend` kiểm tra Gateway local và lỗi 401 khi chưa đăng nhập. Muốn kiểm tra đăng nhập, xoay refresh token, đọc chuyến đi và đăng xuất, đặt `WOLFARI_TEST_EMAIL` và `WOLFARI_TEST_PASSWORD` trong `.env.backend-test.local` rồi chạy `npm run test:backend -- --auth --trips` với tài khoản thử.
- `npm run test:backend:finance` tạo chuyến thử riêng và phát sinh dữ liệu quỹ, theo dõi giá trên Gateway local. Đặt `WOLFARI_MOBILE_ACCEPTANCE=1`, `WOLFARI_DEMO_ACCOUNTS` trỏ đến JSON riêng có `accounts.owner`, `accounts.holder`, `accounts.member` với email và mật khẩu. Bài thử dùng nguồn giá do Gateway cấu hình và dừng các theo dõi sau khi thử.
- Chạy `npx playwright-core install --only-shell chromium` một lần, rồi `npm run test:app` để kiểm tra lint, TypeScript, các bài test, bundle ba nền tảng và luồng xác minh email trên Chromium với API mô phỏng. Có thể dùng Chrome đã cài bằng cách đặt `$env:WOLFARI_BROWSER_CHANNEL = "chrome"`. Báo cáo ở `.cache/app-tests/report.json`.
- Dress code trên mobile hỗ trợ đề xuất một trang phục cho chuyến, ngày hoặc hoạt động. Trưởng nhóm có thể chốt trực tiếp khi Gateway cho phép. Dùng web để quản lý bình chọn, phối màu, ảnh và đề xuất nhiều lựa chọn. Dữ liệu cũ chỉ hiển thị để đọc.

## CI/CD

GitHub Actions chạy `npm ci`, lint, typecheck, unit/contract test, đóng gói Android, iOS, web, kiểm tra giao diện trên Chromium và tạo cấu hình native Android cho mỗi pull request vào `main` và mỗi lần push lên `main`. CI đối chiếu danh mục VietQR với bản backend được ghim trong workflow.

Sau khi kiểm tra thành công trên `main`, EAS tự động tạo APK nếu đã có `EXPO_TOKEN`. Nếu thiếu token, job **Check EAS preview availability** cảnh báo và **Build internal preview** hiện `skipped`. Trường hợp này chưa có APK. Khi đã cấu hình, lỗi xác thực, cấu hình hoặc build EAS vẫn làm workflow thất bại. Để yêu cầu bản cài, chọn **Actions → Mobile CI and preview → Run workflow**, nhánh `main` và nền tảng muốn build. Lần chạy thủ công sẽ báo lỗi nếu thiếu token. Mở liên kết EAS trong log của **Build internal preview** để tải bản cài.

### Build Android

Trong `package.json`, `expo.autolinking.android.buildFromSource` yêu cầu Gradle biên dịch các module `expo-.*` từ mã nguồn đi kèm gói npm. Trên SDK 58, cách này tránh các lần tra cứu `expo.modules.*` trên Maven Central từng trả về HTTP 429 ở bước `:app:mergeReleaseNativeLibs`. Các thư viện Android khác vẫn có thể cần Maven Central.

Build có thể lâu hơn. Khi nâng SDK, có thể thử bỏ cấu hình này và kiểm tra lại bản preview để dùng [module biên dịch sẵn của Expo](https://docs.expo.dev/guides/prebuilt-expo-modules/).

### Cấu hình preview

1. Trong GitHub **Settings → Environments → preview**, thêm secret `EXPO_TOKEN` có quyền build dự án Expo `tan1cus-team/wolfari-mobile`.
2. Trong environment `preview` của dự án Expo, đặt `EXPO_PUBLIC_API_URL` thành URL HTTPS của Gateway, kết thúc bằng `/api/v1`, với visibility **Plain text**. Nếu muốn đối chiếu URL trước khi build, thêm variable cùng tên và giá trị vào environment `preview` trên GitHub.
3. EAS cần có thông tin ký ứng dụng cho từng nền tảng. Nếu chưa thiết lập, chạy `npx eas-cli@latest build --profile preview --platform android` một lần từ máy phát triển. Với iOS, dùng `--platform ios` và thêm các thiết bị thử nghiệm vào provisioning profile. [Hướng dẫn build từ CI của Expo](https://docs.expo.dev/build/building-on-ci/) · [Phân phối nội bộ](https://docs.expo.dev/build/internal-distribution/)
4. Bản cài Android cần `GOOGLE_MAPS_API_KEY` cho bản đồ và tệp `GOOGLE_SERVICES_JSON` cho thông báo đẩy. Nếu thiếu khóa Maps, app vẫn cho phép tìm và lưu địa điểm qua danh sách. Kiểm tra các tính năng native trên thiết bị trước khi phát hành.
