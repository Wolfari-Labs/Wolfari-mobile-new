import * as Clipboard from "expo-clipboard";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { ArrowRight, ClipboardPaste } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";

import { CalendarDays, CircleAlert, Clock, Ticket } from "@/shared/ui/brand-lucide";
import { useSession } from "@/features/auth/session/session-provider";
import { useApi } from "@/shared/api/use-api";
import { useCommand } from "@/shared/hooks/use-command";
import { useResource } from "@/shared/hooks/use-resource";
import { Avatar, Button, Callout, Card, EmptyScene, Heading, Icon, Screen, Text, TextField, toast, TopBar } from "@/shared/ui";
import { photos } from "@/shared/ui/brand";
import { tripDatesLabel } from "../model/invitation-labels";
import { coverPhoto } from "../model/trip-display";
import { pendingInvitation } from "../pending-invitation";
import type { InvitationPreview } from "../types";
import { dateLabel, invitationToken } from "../utils";

export default function InvitationScreen() {
  const params = useLocalSearchParams<{ token?: string; code?: string }>();
  // A scanned invitation QR opens …/invitation?code=XXXX-XXXX; older links use ?token=.
  const linked = params.code ?? params.token;
  const { profile } = useSession();
  return <Invitation key={`${profile?.id ?? "guest"}:${linked ?? ""}`} linked={linked} />;
}

function welcome(name: string, tripId: string) {
  toast.success("Lịch trình, hành lý và quỹ chung của nhóm đã mở cho bạn.", { title: `Chào mừng tới ${name}` });
  router.replace({ pathname: "/trip/[id]", params: { id: tripId } });
}

function Invitation({ linked }: { linked?: string }) {
  const api = useApi();
  const { status } = useSession();
  const command = useCommand();
  const signedIn = status === "authenticated";
  const [restored, setRestored] = useState(pendingInvitation.get);
  const [input, setInput] = useState(linked ?? restored ?? "");
  const [preview, setPreview] = useState<InvitationPreview>();
  const [validation, setValidation] = useState<string>();
  const [reviewedToken, setReviewedToken] = useState<string>();
  const [expired, setExpired] = useState(false);
  const pending = useResource(useCallback(async (signal: AbortSignal) => (await api.trips.myInvitations(signal)).items, [api]), signedIn);

  useEffect(() => {
    if (!preview || preview.status !== "PENDING") return;
    const timer = setInterval(() => setExpired(!(Date.parse(preview.expires_at) > Date.now())), 1000);
    return () => clearInterval(timer);
  }, [preview]);

  async function inspect(value = input) {
    const token = invitationToken(value);
    if (!token) {
      setValidation("Nhập mã mời gồm 8 ký tự, ví dụ K7PQ-4M2X.");
      return;
    }
    setValidation(undefined);
    pendingInvitation.set(token);
    const result = await command.run({ preview: token }, () => api.trips.previewInvitation(token));
    if (result) {
      setPreview(result);
      setReviewedToken(token);
      setExpired(!(Date.parse(result.expires_at) > Date.now()));
    }
  }

  async function paste() {
    const text = await Clipboard.getStringAsync().catch(() => "");
    const token = invitationToken(text);
    if (!token) {
      setValidation("Bộ nhớ tạm chưa có mã mời (dạng XXXX-XXXX).");
      return;
    }
    setInput(token);
    setPreview(undefined);
    setValidation(undefined);
    if (signedIn) await inspect(token);
  }

  // A code saved before sign-up/sign-in (kept 15 minutes) fills the field after an app restart.
  useEffect(() => {
    let active = true;
    void pendingInvitation.restore().then((saved) => {
      if (active && saved) {
        setRestored(saved);
        setInput((current) => current || saved);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // A shared app link opens straight to the trip preview once signed in.
  const latestInspect = useRef(inspect);
  useEffect(() => {
    latestInspect.current = inspect;
  });
  const autoOpened = useRef(false);
  useEffect(() => {
    const token = linked ?? restored;
    if (autoOpened.current || !signedIn || !token || !invitationToken(token)) return;
    autoOpened.current = true;
    void latestInspect.current(token);
  }, [signedIn, linked, restored]);

  async function respond(action: "accept" | "decline") {
    if (!reviewedToken || !preview || preview.status !== "PENDING" || !(Date.parse(preview.expires_at) > Date.now())) {
      setExpired(true);
      return;
    }
    const result = await command.run({ action, token: reviewedToken }, (key) => api.trips.respondInvitation(reviewedToken, action, key));
    if (!result) return;
    pendingInvitation.set(undefined);
    if (action === "accept" && result.membership) welcome(preview.trip_name, result.membership.trip_id);
    else {
      toast.info("Đã từ chối lời mời.");
      router.back();
    }
  }

  function reset() {
    pendingInvitation.set(undefined);
    setReviewedToken(undefined);
    setPreview(undefined);
    setValidation(undefined);
    setInput("");
    command.clearError();
  }

  const problem = validation ?? command.error;

  return (
    <Screen gap={18} refreshing={pending.loading && !!pending.data} onRefresh={signedIn && !preview ? pending.reload : undefined}>
      <TopBar title="Lời mời tham gia" />
      {!preview ? (
        <>
          <View className="items-center gap-2 pt-2">
            <EmptyScene name="invite" on="background" />
            <Heading level={2} className="text-center">
              Đi cùng nhau, vui hơn nhiều!
            </Heading>
            <Text tone="muted" className="text-center">
              Nhập mã 8 ký tự người tổ chức gửi bạn, hoặc dán cả tin nhắn/liên kết mời.
            </Text>
          </View>
          {signedIn && <PendingInvitations invitations={pending.data} />}
          <Card className="gap-3 p-4">
            <TextField
              label="Mã mời"
              icon={Ticket}
              value={input}
              onChangeText={(value) => {
                setInput(value);
                setPreview(undefined);
              }}
              autoCapitalize="characters"
              autoCorrect={false}
              placeholder="VD: K7PQ-4M2X"
              editable={!command.busy}
              onSubmitEditing={() => signedIn && void inspect()}
              right={<Button label="Dán" variant="ghost" size="sm" icon={ClipboardPaste} disabled={command.busy} onPress={() => void paste()} />}
            />
            {problem && (
              <Callout icon={CircleAlert} tone="danger" live>
                {problem}
              </Callout>
            )}
            {signedIn ? (
              <Button label="Xem lời mời" icon={ArrowRight} loading={command.busy} disabled={!input.trim()} onPress={() => void inspect()} />
            ) : (
              <>
                <Text size="sm" tone="muted">
                  Đăng nhập để xem và phản hồi lời mời. Mã sẽ được giữ lại trong 15 phút.
                </Text>
                <Button
                  label="Đăng nhập"
                  onPress={() => {
                    const token = invitationToken(input);
                    if (token) pendingInvitation.set(token);
                    router.push("/sign-in");
                  }}
                />
              </>
            )}
          </Card>
          <Text size="xs" tone="muted" className="text-center">
            Lời mời qua email tự hiện ở đây khi bạn đăng nhập bằng đúng email đó.
          </Text>
        </>
      ) : (
        <>
          <Heading level={2}>Cùng nhau lên đường nhé!</Heading>
          <Card className="gap-4 p-2.5">
            <View className="h-40">
              <Image
                source={photos[coverPhoto({ id: preview.id, name: preview.trip_name, description: null })]}
                style={{ width: "100%", height: "100%", borderRadius: 18 }}
                contentFit="cover"
                accessible={false}
              />
            </View>
            <View className="gap-3 px-2 pb-2">
              <View className="flex-row items-center gap-3">
                <Avatar name={preview.inviter_display_name || "Wolfari"} size={40} />
                <View className="flex-1">
                  <Text weight="bold">{(preview.inviter_display_name || "Một thành viên") + " đã mời bạn"}</Text>
                  <Text size="sm" tone="muted">
                    Tham gia với vai trò thành viên
                  </Text>
                </View>
              </View>
              <Heading level={3}>{preview.trip_name}</Heading>
              {!!tripDatesLabel(preview) && (
                <View className="flex-row items-center gap-2">
                  <Icon as={CalendarDays} size={18} tone="mutedForeground" />
                  <Text>{tripDatesLabel(preview)}</Text>
                </View>
              )}
              <View className="flex-row items-center gap-2">
                <Icon as={Clock} size={18} tone="mutedForeground" />
                <Text size="sm" tone="muted">
                  Hết hạn {dateLabel(preview.expires_at)}
                </Text>
              </View>
            </View>
          </Card>
          {command.error && (
            <Callout icon={CircleAlert} tone="danger" live>
              {command.error}
            </Callout>
          )}
          {preview.status === "PENDING" && !expired ? (
            <View className="gap-2.5">
              <Button label="Chấp nhận lời mời" icon={ArrowRight} block loading={command.busy} onPress={() => void respond("accept")} />
              <Button label="Từ chối" variant="outline" block disabled={command.busy} onPress={() => void respond("decline")} />
            </View>
          ) : (
            <Callout icon={CircleAlert} tone="warning">
              Lời mời này đã được phản hồi hoặc không còn hiệu lực.
            </Callout>
          )}
          <Button label="Nhập mã mời khác" variant="ghost" disabled={command.busy} onPress={reset} />
        </>
      )}
    </Screen>
  );
}

/** Email invitations addressed to my verified email: found here without opening the email. */
function PendingInvitations({ invitations = [] }: { invitations?: InvitationPreview[] }) {
  const api = useApi();
  const command = useCommand();
  const [answered, setAnswered] = useState<string[]>([]);
  const items = invitations.filter((item) => !answered.includes(item.id));

  async function respond(item: InvitationPreview, action: "accept" | "decline") {
    const result = await command.run({ action, invitation: item.id }, (key) => api.trips.respondInvitationById(item.id, action, key));
    if (!result) return;
    setAnswered((current) => [...current, item.id]);
    if (action === "accept" && result.membership) welcome(item.trip_name, result.membership.trip_id);
    else toast.info("Đã từ chối lời mời.");
  }

  if (!items.length && !command.error) return null;
  return (
    <View className="gap-3">
      <Text size="xs" weight="bold" tone="muted" className="px-1 uppercase tracking-[1.3px]">
        Lời mời đang chờ bạn
      </Text>
      {command.error && (
        <Callout icon={CircleAlert} tone="danger" live>
          {command.error}
        </Callout>
      )}
      {items.map((item) => (
        <Card key={item.id} className="gap-3 p-4">
          <View className="flex-row items-center gap-3">
            <Avatar name={item.inviter_display_name || "Wolfari"} size={36} />
            <View className="flex-1">
              <Text weight="bold">{(item.inviter_display_name || "Một thành viên") + " mời bạn"}</Text>
              <Text size="xs" tone="muted">
                Hết hạn {dateLabel(item.expires_at)}
              </Text>
            </View>
          </View>
          <Heading level={3}>{item.trip_name}</Heading>
          {!!tripDatesLabel(item) && <Text tone="muted">{tripDatesLabel(item)}</Text>}
          <View className="flex-row gap-2">
            <Button label="Tham gia" icon={ArrowRight} className="flex-1" accessibilityLabel={`Tham gia ${item.trip_name}`} loading={command.busy} onPress={() => void respond(item, "accept")} />
            <Button label="Từ chối" variant="outline" className="flex-1" disabled={command.busy} onPress={() => void respond(item, "decline")} />
          </View>
        </Card>
      ))}
    </View>
  );
}
