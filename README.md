# Wolfari-mobile-new

## Chạy local trên web và Expo Go

Chạy backend ở `http://127.0.0.1:3000`, sau đó mở hai terminal trong thư mục này:

```powershell
# Terminal 1: cổng API cho web và điện thoại
npm run dev:gateway

# Terminal 2: web, hoặc dùng npm run start:go cho Expo Go
npm run web
```

Để trống `EXPO_PUBLIC_API_URL` khi chạy local. App tự dùng hostname của web hoặc Expo host, cổng `3001`.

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

## CI/CD

GitHub Actions chạy `npm ci`, lint, typecheck, unit/contract test và đóng gói thử Android, iOS, web cho mỗi pull request vào `main` và mỗi lần push lên `main`.

Sau khi CI thành công trên `main`, EAS tạo APK để nhóm cài thử. Mở liên kết EAS trong log của job **Build internal preview** để tải bản cài. Để tạo bản iOS hoặc cả hai nền tảng, chọn **Actions → Mobile CI and preview → Run workflow**, chọn nhánh `main` và nền tảng cần build.

### Build Android

Trong `package.json`, `expo.autolinking.android.buildFromSource` yêu cầu Gradle biên dịch các module `expo-.*` từ mã nguồn đi kèm gói npm. Trên SDK 58, cách này tránh các lần tra cứu `expo.modules.*` trên Maven Central từng trả về HTTP 429 ở bước `:app:mergeReleaseNativeLibs`. Các thư viện Android khác vẫn có thể cần Maven Central.

Build có thể lâu hơn. Khi nâng SDK, có thể thử bỏ cấu hình này và kiểm tra lại bản preview để dùng [module biên dịch sẵn của Expo](https://docs.expo.dev/guides/prebuilt-expo-modules/).

### Cấu hình preview

1. Trong GitHub **Settings → Environments → preview**, thêm secret `EXPO_TOKEN` có quyền build dự án Expo `tan1cus-team/wolfari-mobile`.
2. Trong environment `preview` của dự án Expo, đặt `EXPO_PUBLIC_API_URL` thành URL HTTPS của Gateway, kết thúc bằng `/api/v1`, với visibility **Plain text**. Nếu muốn đối chiếu URL trước khi build, thêm variable cùng tên và giá trị vào environment `preview` trên GitHub.
3. EAS cần có thông tin ký ứng dụng cho từng nền tảng. Nếu chưa thiết lập, chạy `npx eas-cli@latest build --profile preview --platform android` một lần từ máy phát triển. Với iOS, dùng `--platform ios` và thêm các thiết bị thử nghiệm vào provisioning profile. [Hướng dẫn build từ CI của Expo](https://docs.expo.dev/build/building-on-ci/) · [Phân phối nội bộ](https://docs.expo.dev/build/internal-distribution/)
