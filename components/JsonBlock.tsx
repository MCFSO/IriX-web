'use client';

import { Typography, theme } from 'antd';

const { Text } = Typography;

type JsonBlockProps = {
  value: unknown;
  maxHeight?: number;
  emptyText?: string;
};

export default function JsonBlock({ value, maxHeight = 320, emptyText = '（空）' }: JsonBlockProps) {
  const { token } = theme.useToken();

  if (value === undefined || value === null) {
    return <Text type="secondary">{emptyText}</Text>;
  }

  const text =
    typeof value === 'string' ? value : JSON.stringify(value, null, 2);

  if (!text) return <Text type="secondary">{emptyText}</Text>;

  return (
    <pre
      style={{
        margin: 0,
        padding: 12,
        maxHeight,
        overflow: 'auto',
        borderRadius: 10,
        fontSize: 12,
        lineHeight: 1.65,
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        background: token.colorFillQuaternary,
        color: token.colorTextSecondary,
      }}
    >
      {text}
    </pre>
  );
}
