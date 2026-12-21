'use client';

import { Flex, Typography } from 'antd';

const { Title, Paragraph } = Typography;

type PageHeaderProps = {
  title: string;
  description?: string;
  extra?: React.ReactNode;
};

export default function PageHeader({ title, description, extra }: PageHeaderProps) {
  return (
    <Flex
      align="flex-end"
      justify="space-between"
      gap={16}
      wrap
      style={{ marginBottom: 18 }}
    >
      <div>
        <Title level={3} style={{ margin: 0, letterSpacing: '-0.02em' }}>
          {title}
        </Title>
        {description && (
          <Paragraph
            type="secondary"
            style={{ margin: '4px 0 0', fontSize: 13 }}
          >
            {description}
          </Paragraph>
        )}
      </div>
      {extra && <Flex gap={8}>{extra}</Flex>}
    </Flex>
  );
}
