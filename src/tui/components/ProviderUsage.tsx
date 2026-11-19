import type { Component } from "solid-js";
import type { ProviderUsageLines } from "../provider-usage";
import { theme } from "../theme";
import { Text } from "./Text";

export const ProviderUsage: Component<{ lines: ProviderUsageLines }> = (
  props,
) => (
  <box flexDirection="column" height={4} paddingLeft={1}>
    <Text fg={theme.blue}>Usage</Text>
    <Text wrapMode="none">{props.lines.deepseek}</Text>
    <Text wrapMode="none">{props.lines.zai}</Text>
    <Text wrapMode="none">{props.lines.minimax}</Text>
  </box>
);
