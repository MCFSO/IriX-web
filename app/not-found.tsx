'use client';

import Link from 'next/link';
import { Button, Result } from 'antd';

export default function NotFound() {
  return (
    <Result
      status="404"
      title="404"
      subTitle="页面不存在，或者已被移动到其他位置。"
      extra={
        <Link href="/">
          <Button type="primary">返回概览</Button>
        </Link>
      }
    />
  );
}
