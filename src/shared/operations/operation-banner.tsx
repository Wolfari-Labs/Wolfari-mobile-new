import { Hourglass } from "lucide-react-native";
import { Text, View } from "react-native";

import { CircleAlert, CircleCheck } from "@/shared/ui/brand-lucide";
import { useTheme } from "@/shared/theme/theme-provider";
import { Button } from "@/shared/ui/button";
import { Callout } from "@/shared/ui/callout";
import { operationCommitted, operationMessage } from "./controller";
import type { useTripOperation } from "./use-trip-operation";

/**
 * A money write the server has not answered for yet (or that failed): its state, and the safe
 * next step. Nothing shows while there is no pending request and no error.
 */
export function OperationBanner({ operation, onFinish, finishLabel = "Tải lại dữ liệu" }: {
  operation: ReturnType<typeof useTripOperation>;
  onFinish: () => void | Promise<void>;
  finishLabel?: string;
}) {
  const { colors } = useTheme();
  const pending = operation.pending;
  if (!operation.error && operation.ready && !pending) return null;
  const done = operationCommitted(pending);
  const Glyph = done ? CircleCheck : operation.terminal ? CircleAlert : Hourglass;
  const tint = done ? colors.success : operation.terminal ? colors.danger : colors.warning;
  return (
    <View className="gap-3">
      {operation.error && <Callout icon={CircleAlert} tone="danger" live>{operation.error}</Callout>}
      {!operation.ready && <Button label="Đọc lại trạng thái yêu cầu" size="sm" variant="outline" onPress={() => void operation.load()} />}
      {pending && (
        <View accessibilityLiveRegion="polite" className="gap-3 rounded-card border border-border bg-surface p-4">
          <View className="flex-row items-start gap-3">
            <Glyph size={20} color={tint} />
            <View className="flex-1 gap-0.5">
              <Text className="font-sans-bold text-[15px] text-ink">{pending.title}</Text>
              <Text className="font-sans text-[13px] leading-[19px] text-muted-foreground">{operationMessage(pending)}</Text>
            </View>
          </View>
          {operation.terminal ? (
            <Button
              label={finishLabel}
              size="md"
              loading={operation.busy}
              onPress={() => void (async () => { if (await operation.acknowledge()) await onFinish(); })()}
            />
          ) : (
            <>
              <View className="flex-row flex-wrap gap-2">
                <Button label="Kiểm tra trạng thái" size="sm" variant="outline" loading={operation.busy} onPress={() => void operation.check()} />
                {pending.command && pending.operation?.state !== "NEEDS_REVIEW" && (
                  <Button label="Gửi lại cùng yêu cầu" size="sm" variant="secondary" loading={operation.busy} onPress={() => void operation.retry()} />
                )}
              </View>
              {operation.notFound && !pending.command && !pending.operation ? (
                <>
                  <Text className="font-sans text-[13px] leading-[19px] text-muted-foreground">
                    Máy chủ không có yêu cầu này, nên nó chưa được thực hiện. Có thể bỏ yêu cầu rồi kiểm tra lại dữ liệu trước khi làm lại.
                  </Text>
                  <Button
                    label="Bỏ yêu cầu này"
                    size="md"
                    variant="outline"
                    loading={operation.busy}
                    onPress={() => void (async () => { if (await operation.discard()) await onFinish(); })()}
                  />
                </>
              ) : (
                <Text className="font-sans text-[13px] leading-[19px] text-muted-foreground">
                  Ứng dụng sẽ tiếp tục kiểm tra yêu cầu này khi bạn mở lại. Hãy kiểm tra trạng thái trước khi làm thao tác khác.
                </Text>
              )}
            </>
          )}
        </View>
      )}
    </View>
  );
}
