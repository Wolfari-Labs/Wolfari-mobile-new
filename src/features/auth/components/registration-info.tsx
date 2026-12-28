import { openURL } from "expo-linking";
import { useState } from "react";
import { View } from "react-native";

import { Button, Callout, LinkText, Sheet, Text } from "@/shared/ui";

const documents = {
  terms: {
    title: "Điều khoản sử dụng",
    url: process.env.EXPO_PUBLIC_TERMS_URL,
    paragraphs: [
      "Bạn dùng tài khoản của mình để tạo hoặc tham gia chuyến đi. Hãy giữ kín mật khẩu và mã xác minh.",
      "Thay đổi bạn lưu trong lịch trình, hành lý và quỹ chung được chia sẻ với nhóm theo quyền của từng thành viên. Chỉ gửi mã mời cho người bạn muốn thêm vào chuyến đi.",
      "Khi góp quỹ, hãy kiểm tra người nhận và số tiền trước khi chuyển. Báo đã chuyển chỉ gửi yêu cầu xác nhận cho người giữ quỹ.",
    ],
  },
  privacy: {
    title: "Chính sách bảo mật",
    url: process.env.EXPO_PUBLIC_PRIVACY_URL,
    paragraphs: [
      "Wolfari dùng email để đăng nhập và xác minh tài khoản. Tên và ảnh đại diện giúp các thành viên nhận ra bạn trong nhóm.",
      "Nội dung chuyến đi, phân công hành lý và giao dịch quỹ được gửi đến máy chủ để đồng bộ giữa các thành viên có quyền truy cập.",
      "Bạn chọn ảnh khi muốn tải ảnh đại diện, ảnh bìa hoặc chứng từ lên. Hãy kiểm tra ảnh và che thông tin riêng tư không cần thiết trước khi chia sẻ.",
      "Bạn có thể đổi mật khẩu, quản lý các phiên đăng nhập và tùy chỉnh thông báo trong phần tài khoản.",
    ],
  },
};

export function RegistrationInfo() {
  const [selected, setSelected] = useState<keyof typeof documents>();
  const [failed, setFailed] = useState(false);
  const doc = selected && documents[selected];
  return (
    <View className="flex-row flex-wrap justify-center gap-x-4">
      {(["terms", "privacy"] as const).map((key) => (
        <LinkText key={key} label={documents[key].title} onPress={() => { setFailed(false); setSelected(key); }} />
      ))}
      {doc && (
        <Sheet open title={doc.title} onClose={() => setSelected(undefined)}
          footer={<Button label="Quay lại đăng ký" onPress={() => setSelected(undefined)} />}>
          <Text weight="bold">Thông tin tóm tắt</Text>
          {doc.paragraphs.map((paragraph) => <Text key={paragraph}>{paragraph}</Text>)}
          {doc.url?.startsWith("https://") && (
            <LinkText label="Đọc toàn văn" onPress={() => void openURL(doc.url!).catch(() => setFailed(true))} />
          )}
          {failed && <Callout tone="warning">Chưa mở được tài liệu. Hãy kiểm tra kết nối và thử lại.</Callout>}
        </Sheet>
      )}
    </View>
  );
}
