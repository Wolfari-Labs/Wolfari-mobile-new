import DateTimePicker from "@react-native-community/datetimepicker";
import { useState } from "react";

import { useTheme } from "@/shared/theme/theme-provider";
import { Button } from "../button";
import { Sheet } from "../sheet";
import { Heading } from "../text";
import type { DateTimePickerDialogProps } from "./picker.types";
import { minimumPickerDate, pickerText, pickerValue } from "./values";

export function DateTimePickerDialog({ visible, title, mode, value, minimum, onConfirm, onClose }: DateTimePickerDialogProps) {
  const { colors, scheme } = useTheme();
  const [draft, setDraft] = useState(() => pickerValue(value, mode));
  const [openedWith, setOpenedWith] = useState<string>();
  // Re-seed the wheel from the field each time the sheet opens.
  if (visible && openedWith !== value) {
    setOpenedWith(value);
    setDraft(pickerValue(value, mode));
  } else if (!visible && openedWith !== undefined) setOpenedWith(undefined);
  return (
    <Sheet
      open={visible}
      title={title}
      onClose={onClose}
      footer={
        <Button
          label="Xong"
          onPress={() => {
            onConfirm(pickerText(draft, mode));
            onClose();
          }}
        />
      }
    >
      <Heading level={2} className="text-center">
        {pickerText(draft, mode)}
      </Heading>
      <DateTimePicker
        value={draft}
        mode={mode}
        display={mode === "date" ? "inline" : "spinner"}
        locale="vi-VN"
        timeZoneName="UTC"
        themeVariant={scheme}
        textColor={colors.foreground}
        accentColor={colors.primary}
        minimumDate={mode === "date" ? (minimumPickerDate(minimum) ?? new Date("2000-01-01T00:00:00Z")) : undefined}
        onValueChange={(_event, date) => setDraft(date)}
        accessibilityLabel={title}
        style={{ alignSelf: "stretch" }}
      />
    </Sheet>
  );
}
