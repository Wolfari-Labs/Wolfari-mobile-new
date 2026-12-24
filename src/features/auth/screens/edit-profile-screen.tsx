import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { ShieldCheck } from "lucide-react-native";
import { useCallback, useRef, useState } from "react";
import { Platform, Pressable, View } from "react-native";

import { Camera, CircleAlert, Mail, Trash2, UserRound } from "@/shared/ui/brand-lucide";
import { useApi } from "@/shared/api/use-api";
import { useCommand } from "@/shared/hooks/use-command";
import { useResource } from "@/shared/hooks/use-resource";
import { Avatar, Badge, Button, Callout, Card, Icon, ResourceState, Screen, Text, TextField, toast, TopBar } from "@/shared/ui";
import { ProfileAvatar } from "../components/profile-avatar";
import { useSession } from "../session/session-provider";
import type { Profile } from "../types";

const MAX_BYTES = 10 * 1024 * 1024;

export default function EditProfileScreen() {
  const api = useApi();
  const [edition, setEdition] = useState(0);
  const resource = useResource(useCallback((signal: AbortSignal) => api.request<Profile>("/me", { signal }), [api]));
  if (!resource.data)
    return (
      <Screen>
        <TopBar title="Thông tin cá nhân" />
        <ResourceState loading={resource.loading} error={resource.error} hasData={false} onRetry={() => void resource.reload()} />
      </Screen>
    );
  return <ProfileForm key={edition} resource={resource} onReplace={() => setEdition((value) => value + 1)} />;
}

function ProfileForm({ resource, onReplace }: { resource: ReturnType<typeof useResource<Profile>>; onReplace(): void }) {
  const api = useApi();
  const command = useCommand();
  const { updateProfile } = useSession();
  const profile = resource.data!;
  const [baseVersion] = useState(profile.version);
  const stale = baseVersion !== profile.version;
  const blocked = stale || resource.loading || !!resource.error;
  const [name, setName] = useState(profile.full_name);
  const [validation, setValidation] = useState<string>();
  const [photo, setPhoto] = useState<ImagePicker.ImagePickerAsset | null>();
  const [picking, setPicking] = useState(false);
  const pickerLock = useRef(false);
  const uploaded = useRef<string | undefined>(undefined);

  async function choosePhoto() {
    if (pickerLock.current || command.busy) return;
    pickerLock.current = true;
    setPicking(true);
    setValidation(undefined);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.85 });
      if (result.canceled) return;
      const asset = result.assets[0];
      const mime = asset.mimeType ?? (/\.png(?:\?|$)/i.test(asset.uri) ? "image/png" : /\.jpe?g(?:\?|$)/i.test(asset.uri) ? "image/jpeg" : "");
      if (!["image/jpeg", "image/png"].includes(mime) || (asset.fileSize ?? 0) > MAX_BYTES || asset.width * asset.height > 40_000_000) {
        setValidation("Chọn ảnh JPEG/PNG tối đa 10 MB và 40 megapixel.");
        return;
      }
      uploaded.current = undefined;
      setPhoto({ ...asset, mimeType: mime });
    } catch {
      setValidation("Chưa thể mở thư viện ảnh. Vui lòng thử lại.");
    } finally {
      pickerLock.current = false;
      setPicking(false);
    }
  }

  async function save() {
    if (blocked || command.busy || picking) return;
    const trimmed = name.trim();
    if (!trimmed || trimmed.length > 150) {
      setValidation("Họ và tên cần từ 1 đến 150 ký tự.");
      return;
    }
    setValidation(undefined);
    const input = { full_name: trimmed, expected_version: baseVersion };
    const result = await command.run({ ...input, photo: photo?.uri ?? photo }, async () => {
      if (photo && !uploaded.current) {
        const body = new FormData();
        if (Platform.OS === "web") {
          if (!photo.file) throw new Error("Chưa thể đọc ảnh đã chọn. Hãy chọn lại.");
          body.append("file", photo.file);
        } else {
          // React Native's multipart implementation accepts a local URI descriptor.
          body.append("file", { uri: photo.uri, type: photo.mimeType, name: photo.mimeType === "image/png" ? "avatar.png" : "avatar.jpg" } as unknown as Blob);
        }
        uploaded.current = (await api.account.uploadAvatar(body)).object_key;
      }
      return api.request<Profile>("/me", {
        method: "PATCH",
        body: { ...input, ...(photo === null ? { avatar_object_key: null } : uploaded.current ? { avatar_object_key: uploaded.current } : {}) },
      });
    });
    if (result) {
      updateProfile(result);
      resource.setData(result);
      toast.success("Đã cập nhật thông tin cá nhân.");
      router.back();
    }
  }

  const removing = photo === null;
  const hasPhoto = !!photo || (!!profile.avatar && !removing);
  const changed = name.trim() !== profile.full_name || photo !== undefined;
  const verified = !!profile.email_verified_at;

  return (
    <Screen
      gap={18}
      footer={
        <Button
          label={changed ? "Lưu thay đổi" : "Chưa có thay đổi"}
          block
          loading={command.busy}
          disabled={picking || blocked || !changed}
          onPress={() => void save()}
        />
      }
    >
      <TopBar title="Thông tin cá nhân" />
      <View className="items-center gap-2 pt-1">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Chọn ảnh đại diện"
          disabled={command.busy || picking}
          onPress={() => void choosePhoto()}
          className="active:opacity-80"
        >
          <View className="rounded-full border-4 border-primary-soft">
            {photo ? (
              <Avatar name={name || profile.full_name} uri={photo.uri} size={112} ring={false} />
            ) : (
              <ProfileAvatar profile={removing ? { ...profile, avatar: null } : profile} size={112} ring={false} />
            )}
          </View>
          <View className="absolute bottom-1 right-1 h-9 w-9 items-center justify-center rounded-full border-4 border-background bg-primary">
            <Icon as={Camera} size={15} tone="primaryForeground" />
          </View>
        </Pressable>
        <Text weight="bold" size="lg" className="text-center" numberOfLines={2}>
          {name.trim() || profile.full_name}
        </Text>
        <View className="flex-row justify-center gap-2">
          <Button label={hasPhoto ? "Đổi ảnh" : "Thêm ảnh"} variant="ghost" size="sm" icon={Camera} loading={picking} disabled={command.busy} onPress={() => void choosePhoto()} />
          {hasPhoto && (
            <Button
              label="Gỡ ảnh"
              variant="ghost"
              size="sm"
              icon={Trash2}
              disabled={command.busy || picking}
              onPress={() => {
                uploaded.current = undefined;
                setPhoto(null);
              }}
            />
          )}
        </View>
        <Text size="xs" tone="muted" className="text-center">
          {photo ? "Ảnh mới sẽ được lưu khi bấm Lưu thay đổi." : removing ? "Ảnh sẽ được gỡ khi bấm Lưu thay đổi." : "JPEG/PNG · tối đa 10 MB"}
        </Text>
      </View>

      {stale && (
        <Callout icon={CircleAlert} tone="warning">
          Hồ sơ vừa được cập nhật ở nơi khác.{" "}
          <Text weight="bold" tone="primary" onPress={onReplace}>
            Tải bản mới nhất
          </Text>
        </Callout>
      )}
      {(validation || command.error || resource.error) && (
        <Callout icon={CircleAlert} tone="danger" live>
          {validation ?? command.error ?? resource.error}
        </Callout>
      )}

      <Card className="gap-2 p-4">
        <TextField label="Họ và tên" icon={UserRound} value={name} onChangeText={setName} maxLength={150} editable={!command.busy} autoComplete="name" />
        <Text size="xs" tone="muted">
          Tên này hiện với bạn đồng hành trong chuyến đi, quỹ và lời mời.
        </Text>
      </Card>

      <Card className="gap-3 p-4">
        <Text size="xs" weight="bold" tone="muted" className="uppercase tracking-[1.2px]">
          Email đăng nhập
        </Text>
        <View className="min-h-11 flex-row items-center gap-3">
          <Icon as={Mail} size={18} tone="mutedForeground" />
          <Text selectable className="flex-1" numberOfLines={1}>
            {profile.email}
          </Text>
          <Badge label={verified ? "Đã xác minh" : "Chưa xác minh"} tone={verified ? "success" : "warning"} icon={verified ? ShieldCheck : CircleAlert} />
        </View>
        <Text size="xs" tone="muted">
          Email dùng để nhận lời mời và khôi phục tài khoản; hiện chưa đổi được trong ứng dụng.
        </Text>
        {!verified && <Button label="Xác minh email ngay" variant="secondary" size="sm" onPress={() => router.push("/verify-email")} />}
      </Card>
    </Screen>
  );
}
